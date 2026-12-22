import os
import json
import uuid
import sqlite3
from datetime import datetime
from contextlib import asynccontextmanager
from typing import Optional

import numpy as np
import joblib
import onnxruntime as ort
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

DB_PATH = os.getenv("DB_PATH", "fundraising.db")
ARTIFACTS_DIR = os.getenv("ARTIFACTS_DIR", "artifacts")

ml_state = {}


def init_db():
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS campaigns (
                pet_id TEXT PRIMARY KEY,
                pet_name TEXT,
                goal_rm REAL,
                raised_rm REAL,
                brand_matched_rm REAL,
                donor_count INTEGER
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS pledges (
                pledge_id TEXT PRIMARY KEY,
                pet_id TEXT,
                donor_name TEXT,
                amount_rm REAL,
                brand_match_rm REAL,
                platform_tip_rm REAL,
                payment_rail TEXT,
                is_recurring INTEGER,
                status TEXT,
                created_at TEXT
            )
        """)
        # Seed demo campaigns
        seeds = [
            ("pet_senior_01", "Uncle Buster (8yo)", 180.0, 65.0, 40.0, 3),
            ("pet_puppy_02", "Mochi (3mo)", 90.0, 45.0, 0.0, 2),
            ("pet_injured_03", "Kopi (2yo)", 320.0, 110.0, 80.0, 4),
        ]
        for s in seeds:
            conn.execute(
                "INSERT OR IGNORE INTO campaigns VALUES (?, ?, ?, ?, ?, ?)", s
            )


def load_ml_artifacts():
    risk_path = os.path.join(ARTIFACTS_DIR, "long_stay_risk.onnx")
    uplift_path = os.path.join(ARTIFACTS_DIR, "dynamic_ask_uplift.onnx")
    iso_path = os.path.join(ARTIFACTS_DIR, "fair_cost_isoforest.joblib")
    text_path = os.path.join(ARTIFACTS_DIR, "text_pipeline.joblib")

    if all(os.path.exists(p) for p in [risk_path, uplift_path, iso_path, text_path]):
        ml_state["risk_sess"] = ort.InferenceSession(risk_path)
        ml_state["uplift_sess"] = ort.InferenceSession(uplift_path)
        ml_state["iso_forest"] = joblib.load(iso_path)
        ml_state["text_pipe"] = joblib.load(text_path)
        ml_state["loaded"] = True
        print("Loaded ONNX & Joblib artifacts successfully.")
    else:
        ml_state["loaded"] = False
        print("Artifacts not found in ./artifacts; running calibrated fallback engine.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    load_ml_artifacts()
    yield
    ml_state.clear()


app = FastAPI(title="PetFinder.my Smart Sponsor ML API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- Pydantic Schemas ---
class PetProfileInput(BaseModel):
    pet_id: str = "pet_senior_01"
    pet_name: str = "Uncle Buster"
    pet_type: int = Field(1, description="1=Dog, 2=Cat")
    age_months: int = 96
    breed1: int = 307
    gender: int = 1
    color1: int = 1
    maturity_size: int = 2
    fur_length: int = 1
    vaccinated: int = 1
    dewormed: int = 1
    sterilized: int = 2
    health: int = 2  # 1=Healthy, 2=Minor Injury, 3=Serious
    quantity: int = 1
    fee: float = 0.0
    photo_amt: int = 2
    video_amt: int = 0
    rescuer_id: str = "rescuer_0104"
    description: str = "Senior dog recovering from tick fever, gentle and needs monthly meds."
    requested_goal_rm: float = 180.0
    # Visitor Context
    is_payday: bool = False
    is_mobile: bool = True
    is_returning_donor: bool = False


class CheckoutCreateRequest(BaseModel):
    pet_id: str
    donor_name: str = "Kind Sponsor"
    amount_rm: float
    platform_tip_rm: float = 0.0
    payment_rail: str = "DuitNow QR / FPX"
    is_recurring: bool = False
    brand_match_eligible: bool = True


class WebhookPayload(BaseModel):
    pledge_id: str
    status: str = "PAID"
    provider_ref: str = "SIM_FPX_99281"


# --- Feature Extraction & Inference ---
def build_feature_vector(p: PetProfileInput) -> np.ndarray:
    age = float(np.clip(p.age_months, 0, 240))
    log_age = float(np.log1p(age))
    is_senior = float(age >= 60)
    is_puppy = float(age <= 4)
    is_purebred = float(p.breed1 != 307)
    is_black = float(p.color1 == 1)

    vacc = float(p.vaccinated == 1)
    deworm = float(p.dewormed == 1)
    steril = float(p.sterilized == 1)
    care_gap = float((p.vaccinated != 1) + (p.dewormed != 1) + (p.sterilized != 1))

    desc_len = float(min(len(p.description), 2000))
    urgent_kw = float(
        any(
            k in p.description.lower()
            for k in ["urgent", "injured", "surgery", "fever", "blind", "parvo", "stray", "drain"]
        )
    )

    if ml_state.get("loaded"):
        pipe = ml_state["text_pipe"]
        res_vol = float(np.log1p(pipe["rescuer_map"].get(p.rescuer_id, 1)))
        svd_feats = pipe["svd"].transform(pipe["tfidf"].transform([p.description]))[0]
    else:
        res_vol = 1.1
        svd_feats = np.zeros(8, dtype=np.float32)

    base = [
        float(p.pet_type), age, log_age, is_senior, is_puppy,
        float(p.gender), float(p.maturity_size), float(p.fur_length),
        is_purebred, is_black, vacc, deworm, steril, float(p.health),
        care_gap, float(p.quantity), float(p.fee), float(p.photo_amt),
        float(p.video_amt), desc_len, urgent_kw, res_vol,
    ]
    return np.array([base + list(svd_feats)], dtype=np.float32)


@app.post("/api/v1/score")
def score_pet_and_recommend(p: PetProfileInput):
    x_vec = build_feature_vector(p)

    # 1. Long-Stay Risk Prediction (ONNX)
    if ml_state.get("loaded"):
        probs = ml_state["risk_sess"].run(None, {"float_input": x_vec})[1]
        long_stay_prob = float(probs[0][1])
    else:
        logit = (
            0.024 * p.age_months
            + 0.85 * (p.health - 1)
            + 0.35 * (p.color1 == 1)
            - 0.08 * min(p.photo_amt, 10)
            - 1.1
        )
        long_stay_prob = float(1 / (1 + np.exp(-logit)))

    # 2. Fair-Cost Anomaly Check (Isolation Forest)
    cost_vec = np.array(
        [[p.pet_type, p.age_months, p.health, x_vec[0, 14], p.quantity, p.requested_goal_rm]],
        dtype=np.float32,
    )
    if ml_state.get("loaded"):
        is_fair_cost = bool(ml_state["iso_forest"].predict(cost_vec)[0] == 1)
    else:
        expected_max = 60 + 30 * x_vec[0, 14] + 130 * (p.health - 1) + (50 if p.age_months >= 60 else 0)
        is_fair_cost = bool(p.requested_goal_rm <= expected_max * 1.45)

    # 3. Dynamic Ask Optimization (ONNX Uplift Model)
    candidate_asks = [15.0, 35.0, 75.0]
    ev_scores = {}
    for ask in candidate_asks:
        ctx = np.array(
            [[
                long_stay_prob,
                float(is_fair_cost),
                float(p.is_payday),
                float(p.is_mobile),
                float(p.is_returning_donor),
                ask,
            ]],
            dtype=np.float32,
        )
        if ml_state.get("loaded"):
            p_don = float(ml_state["uplift_sess"].run(None, {"float_input": ctx})[1][0][1])
        else:
            l = -2.4 + 0.9 * long_stay_prob + 0.5 * p.is_payday - 0.02 * ask + 0.01 * ask * p.is_payday
            p_don = float(1 / (1 + np.exp(-l)))
        ev_scores[ask] = round(p_don * ask, 3)

    recommended_ask = max(ev_scores, key=ev_scores.get)

    # Tiering & Brand Bounty Logic
    if long_stay_prob >= 0.65:
        tier = "Urgent Medical / Senior"
        milestone_label = "30-Day Urgent Care & Meds Sponsor"
        brand_match_active = is_fair_cost
    elif long_stay_prob >= 0.35:
        tier = "Priority Foster"
        milestone_label = "Monthly Nutrition & Deworming Pack"
        brand_match_active = is_fair_cost
    else:
        tier = "Standard Care"
        milestone_label = "Starter Vaccination & Shelter Support"
        brand_match_active = False

    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute(
            "SELECT goal_rm, raised_rm, brand_matched_rm, donor_count FROM campaigns WHERE pet_id = ?",
            (p.pet_id,),
        ).fetchone()
        if not row:
            conn.execute(
                "INSERT INTO campaigns VALUES (?, ?, ?, ?, ?, ?)",
                (p.pet_id, p.pet_name, p.requested_goal_rm, 0.0, 0.0, 0),
            )
            row = (p.requested_goal_rm, 0.0, 0.0, 0)

    return {
        "pet_id": p.pet_id,
        "ml_inference": {
            "mode": "onnx_runtime" if ml_state.get("loaded") else "calibrated_fallback",
            "long_stay_probability": round(long_stay_prob, 3),
            "urgency_tier": tier,
            "milestone_label": milestone_label,
            "verified_fair_cost": is_fair_cost,
            "brand_match_2x_active": brand_match_active,
            "candidate_asks_rm": candidate_asks,
            "recommended_ask_rm": recommended_ask,
            "expected_value_by_ask": ev_scores,
        },
        "campaign": {
            "goal_rm": row[0],
            "raised_rm": row[1],
            "brand_matched_rm": row[2],
            "donor_count": row[3],
        },
    }


@app.post("/api/v1/checkout/create")
def create_simulated_checkout(req: CheckoutCreateRequest):
    pledge_id = f"plg_{uuid.uuid4().hex[:10]}"
    brand_match = req.amount_rm if req.brand_match_eligible else 0.0
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute(
            "INSERT INTO pledges VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                pledge_id,
                req.pet_id,
                req.donor_name,
                req.amount_rm,
                brand_match,
                req.platform_tip_rm,
                req.payment_rail,
                int(req.is_recurring),
                "PENDING",
                datetime.utcnow().isoformat(),
            ),
        )
    return {
        "pledge_id": pledge_id,
        "payment_rail": req.payment_rail,
        "total_charge_rm": req.amount_rm + req.platform_tip_rm,
        "brand_match_reserved_rm": brand_match,
        "simulated_webhook_url": "/api/v1/webhooks/payment",
    }


@app.post("/api/v1/webhooks/payment")
def handle_payment_webhook(payload: WebhookPayload):
    if payload.status != "PAID":
        return {"status": "ignored"}
    with sqlite3.connect(DB_PATH) as conn:
        pledge = conn.execute(
            "SELECT pet_id, amount_rm, brand_match_rm, status FROM pledges WHERE pledge_id = ?",
            (payload.pledge_id,),
        ).fetchone()
        if not pledge:
            raise HTTPException(status_code=404, detail="Pledge not found")
        if pledge[3] == "PAID":
            return {"status": "already_processed"}
        pet_id, amount_rm, brand_match_rm, _ = pledge
        conn.execute(
            "UPDATE pledges SET status = 'PAID' WHERE pledge_id = ?", (payload.pledge_id,)
        )
        conn.execute(
            """
            UPDATE campaigns
            SET raised_rm = raised_rm + ?,
            brand_matched_rm = brand_matched_rm + ?,
            donor_count = donor_count + 1
            WHERE pet_id = ?
            """,
            (amount_rm, brand_match_rm, pet_id),
        )
        updated = conn.execute(
            "SELECT goal_rm, raised_rm, brand_matched_rm, donor_count FROM campaigns WHERE pet_id = ?",
            (pet_id,),
        ).fetchone()
    return {
        "status": "PAID",
        "provider_ref": payload.provider_ref,
        "campaign": {
            "goal_rm": updated[0],
            "raised_rm": updated[1],
            "brand_matched_rm": updated[2],
            "donor_count": updated[3],
        },
    }


@app.get("/api/v1/ledger/{pet_id}")
def get_pet_ledger(pet_id: str):
    with sqlite3.connect(DB_PATH) as conn:
        rows = conn.execute(
            """
            SELECT donor_name, amount_rm, brand_match_rm, payment_rail, is_recurring, created_at
            FROM pledges WHERE pet_id = ? AND status = 'PAID'
            ORDER BY created_at DESC LIMIT 8
            """,
            (pet_id,),
        ).fetchall()
    return [
        {
            "donor_name": r[0],
            "amount_rm": r[1],
            "brand_match_rm": r[2],
            "payment_rail": r[3],
            "is_recurring": bool(r[4]),
            "created_at": r[5],
        }
        for r in rows
    ]
