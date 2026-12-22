# PetFinder.my Smart Sponsor & Urgent-Care Match

An embeddable, machine-learning-powered micro-sponsorship engine built for **PetFinder.my**, animal shelters, and independent rescuers.

Smart Sponsor identifies pets at high risk of staying unadopted for over 30 days, converts their immediate care needs into transparent micro-milestones, verifies fair-cost pricing to protect donor trust, and dynamically optimizes donation ask tiers—running on lightweight **ONNX Runtime** CPU inference costing **~\$2.15/month per 1,000 active users**.

---

## Live Links & Submission Artifacts

* **Live Demo & Embed Preview:** `[Insert Vercel URL]` *(Includes a top **Judge Demo Mode** bar to test real-time ONNX inference and simulated payment webhooks)*
* **Public Kaggle Notebook (Training, Validation & ONNX Export):** `[Insert Kaggle Notebook URL]`
* **Video Walkthrough (< 3 mins):** `[Insert YouTube URL]`

---

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    PetFinder.my Pet Profile / Standalone App            │
│                 React Embeddable Widget (SmartSponsorWidget)            │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ POST /api/v1/score
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│               FastAPI Inference & Ledger Backend (CPU / Docker)         │
│                                                                         │
│  1. LightGBM + TF-IDF/SVD (.onnx)  ──► Long-Stay Risk (>30d) & Urgency  │
│  2. Isolation Forest (.joblib)     ──► Fair-Cost Anomaly Guardrail      │
│  3. HistGradientBoosting (.onnx)   ──► Contextual Dynamic-Ask Optimizer │
│  4. SQLite Ledger & Bounty Engine  ──► 2x Brand Match + Webhook Payouts │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Features
1. **Long-Stay & Urgent-Care Risk Scoring:** Uses pet attributes (age, species, primary color, health status, vaccination/sterilization gaps, photo count) and 8-dimensional SVD text features to flag overlooked pets and unlock **2x Pet-Brand Bounty matching**.
2. **Fair-Cost Anomaly Guardrail:** Evaluates rescuer milestone targets against historical baselines for the pet's species, age, and medical severity, displaying a **`✓ Verified Fair Cost`** badge or pausing brand matching on inflated targets.
3. **Contextual Dynamic-Ask Optimization:** Selects the optimal default ask tier (`RM 15`, `RM 35`, or `RM 75`) that maximizes expected fundraising revenue based on pet urgency, verified trust status, payday timing, and visitor context.
4. **Zero-Fee Shelter Economics:** Shelters receive 100% of direct donor pledges and brand-matched bounties, while an optional 5% donor tip covers payment rail and hosting costs.

---

## Repository Structure

```text
petfinder-smart-sponsor/
├── .gitignore
├── README.md
├── backend/
│   ├── artifacts/                  # ONNX & Joblib artifacts exported from Kaggle
│   │   ├── long_stay_risk.onnx
│   │   ├── dynamic_ask_uplift.onnx
│   │   ├── fair_cost_isoforest.joblib
│   │   ├── text_pipeline.joblib
│   │   └── feature_columns.json
│   ├── main.py                     # FastAPI server, ONNX inference, SQLite & webhooks
│   ├── requirements.txt
│   └── Dockerfile                  # Lightweight CPU container (~180MB)
└── frontend/
    ├── src/
    │   ├── App.tsx                 # Standalone PetFinder.my showcase + Judge Demo Bar
    │   └── SmartSponsorWidget.tsx  # Drop-in embeddable React widget
    └── package.json
```

---

## Local Setup & Quickstart

### 1. Run the FastAPI Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
* Interactive API docs are available at `http://localhost:8000/docs`.
* If `backend/artifacts/` is empty, the server automatically falls back to a calibrated scoring engine; drop in the exported `.onnx` and `.joblib` files from the Kaggle Notebook to run full ONNX Runtime inference.

### 2. Run the React Frontend & Widget
```bash
cd frontend
npm install
npm run dev
```
* Open `http://localhost:5173` to interact with the simulated PetFinder.my pet profile and **Judge Demo Mode** presets.

---

## Core API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/v1/score` | Runs ONNX long-stay risk, Isolation Forest cost verification, and dynamic ask optimization for a pet profile + visitor session. |
| `POST` | `/api/v1/checkout/create` | Creates a pending micro-sponsorship pledge (`DuitNow QR / FPX`, `ToyyibPay`, or `Stripe`) and reserves eligible 2x brand-match funds. |
| `POST` | `/api/v1/webhooks/payment` | Processes payment gateway confirmation callbacks and updates the campaign progress bar and ledger in real time. |
| `GET` | `/api/v1/ledger/{pet_id}` | Returns recent verified sponsorships and matched brand bounties for transparent donor display. |

### Sample `/api/v1/score` Request
```json
{
  "pet_id": "pet_senior_01",
  "pet_name": "Uncle Buster (8yo)",
  "pet_type": 1,
  "age_months": 96,
  "health": 2,
  "color1": 1,
  "vaccinated": 1,
  "dewormed": 1,
  "sterilized": 2,
  "photo_amt": 2,
  "description": "Senior dog recovering from tick fever, gentle and needs monthly meds.",
  "requested_goal_rm": 180.0,
  "is_payday": true,
  "is_mobile": true,
  "is_returning_donor": false
}
```

---

## Monthly Unit Economics (Per 1,000 Active Users)

* **Frontend Hosting (Vercel / Cloudflare Pages):** `$0.00 / mo` (Free tier)
* **Backend & ONNX CPU Inference (Cloud Run / Render):** `~$0.15 / mo` (~2,000 requests @ <15ms CPU time)
* **Database (SQLite / Supabase Free Tier):** `$0.00 / mo`
* **Payment Gateway Processing (Covered by optional 5% donor tip):** `~$2.00 / mo`
* **Total Infrastructure Overhead:** **`~$2.15 / month`** (~0.3% of projected `RM 3,240` / `$729` monthly funds raised per 1,000 active visitors).
