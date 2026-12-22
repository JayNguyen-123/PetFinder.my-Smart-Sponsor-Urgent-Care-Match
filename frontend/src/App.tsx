import React, { useState } from "react";
import { SmartSponsorWidget } from "./SmartSponsorWidget";

const PRESETS = {
  urgentSenior: {
    pet_id: "pet_senior_01",
    pet_name: "Uncle Buster (8yo)",
    pet_type: 1,
    age_months: 96,
    breed1: 307,
    gender: 1,
    color1: 1,
    maturity_size: 2,
    fur_length: 1,
    vaccinated: 1,
    dewormed: 1,
    sterilized: 2,
    health: 2,
    quantity: 1,
    fee: 0,
    photo_amt: 2,
    video_amt: 0,
    rescuer_id: "rescuer_0104",
    description: "Senior black mixed-breed recovering from tick fever, gentle and needs monthly meds.",
    requested_goal_rm: 180,
    is_payday: false,
    is_mobile: true,
    is_returning_donor: false,
  },
  paydayVisitor: {
    pet_id: "pet_injured_03",
    pet_name: "Kopi (2yo)",
    pet_type: 1,
    age_months: 24,
    breed1: 307,
    gender: 2,
    color1: 2,
    maturity_size: 2,
    fur_length: 1,
    vaccinated: 2,
    dewormed: 2,
    sterilized: 2,
    health: 3,
    quantity: 1,
    fee: 0,
    photo_amt: 1,
    video_amt: 0,
    rescuer_id: "rescuer_0882",
    description: "Found injured near highway, urgent surgery and recovery care needed.",
    requested_goal_rm: 320,
    is_payday: true,
    is_mobile: false,
    is_returning_donor: true,
  },
  inflatedGoalTest: {
    pet_id: "pet_puppy_02",
    pet_name: "Mochi (3mo)",
    pet_type: 2,
    age_months: 3,
    breed1: 266,
    gender: 2,
    color1: 3,
    maturity_size: 1,
    fur_length: 2,
    vaccinated: 1,
    dewormed: 1,
    sterilized: 1,
    health: 1,
    quantity: 1,
    fee: 50,
    photo_amt: 8,
    video_amt: 1,
    rescuer_id: "rescuer_0411",
    description: "Healthy playful kitten ready for adoption.",
    requested_goal_rm: 750, // Deliberately inflated to trigger Isolation Forest Fair-Cost filter
    is_payday: false,
    is_mobile: true,
    is_returning_donor: false,
  },
};

export default function App() {
  const [activeKey, setActiveKey] = useState<keyof typeof PRESETS>("urgentSenior");
  const profile = PRESETS[activeKey];

  return (
    <div style={{ minHeight: "100vh", background: "#f8fafc", fontFamily: "system-ui, sans-serif" }}>
      {/* Judge Demo Control Bar */}
      <div
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: "10px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ fontSize: 13 }}>
          <strong>JUDGE DEMO MODE:</strong> Test real-time ONNX inference & dynamic ask shifts →
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => setActiveKey("urgentSenior")} style={btnStyle(activeKey === "urgentSenior")}>
            1. Overlooked Senior Dog
          </button>
          <button onClick={() => setActiveKey("paydayVisitor")} style={btnStyle(activeKey === "paydayVisitor")}>
            2. Urgent Surgery + Payday User
          </button>
          <button onClick={() => setActiveKey("inflatedGoalTest")} style={btnStyle(activeKey === "inflatedGoalTest")}>
            3. Anomaly Cost Guardrail
          </button>
        </div>
      </div>

      {/* Simulated PetFinder.my Pet Profile Layout */}
      <div
        style={{
          maxWidth: 960,
          margin: "32px auto",
          padding: "0 16px",
          display: "grid",
          gridTemplateColumns: "1fr 420px",
          gap: 28,
        }}
      >
        <div style={{ background: "#fff", padding: 24, borderRadius: 14, border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#ea580c" }}>
            PETFINDER.MY LISTING PREVIEW • ID #{profile.pet_id}
          </span>
          <h1 style={{ margin: "6px 0 12px", fontSize: 28, color: "#0f172a" }}>{profile.pet_name}</h1>
          <p style={{ color: "#334155", lineHeight: 1.6 }}>{profile.description}</p>

          <div
            style={{
              marginTop: 20,
              padding: 14,
              borderRadius: 10,
              background: "#f1f5f9",
              fontSize: 13,
              color: "#334155",
            }}
          >
            <strong>How the Embedded Plugin Works:</strong> When a visitor opens any PetFinder.my
            profile, this lightweight widget sends pet attributes and anonymized session context to
            our scale-to-zero FastAPI ONNX engine (&lt;15ms CPU inference) to personalize micro-sponsorship
            milestones and unlock 2x pet-brand matching for high-risk pets.
          </div>
        </div>

        {/* Embedded Widget */}
        <SmartSponsorWidget petProfile={profile} />
      </div>
    </div>
  );
}

const btnStyle = (active: boolean): React.CSSProperties => ({
  padding: "6px 12px",
  borderRadius: 8,
  border: "none",
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  background: active ? "#22c55e" : "#334155",
  color: "#fff",
});
