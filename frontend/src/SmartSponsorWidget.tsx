import React, { useEffect, useState } from "react";

export interface PetContextProps {
  apiBase?: string;
  petProfile: {
    pet_id: string;
    pet_name: string;
    pet_type: number;
    age_months: number;
    breed1: number;
    gender: number;
    color1: number;
    maturity_size: number;
    fur_length: number;
    vaccinated: number;
    dewormed: number;
    sterilized: number;
    health: number;
    quantity: number;
    fee: number;
    photo_amt: number;
    video_amt: number;
    rescuer_id: string;
    description: string;
    requested_goal_rm: number;
    is_payday: boolean;
    is_mobile: boolean;
    is_returning_donor: boolean;
  };
}

export const SmartSponsorWidget: React.FC<PetContextProps> = ({
  apiBase = import.meta.env.VITE_API_URL || "http://localhost:8000",
,
  petProfile,
}) => {
  const [data, setData] = useState<any>(null);
  const [ledger, setLedger] = useState<any[]>([]);
  const [selectedAsk, setSelectedAsk] = useState<number>(35);
  const [isRecurring, setIsRecurring] = useState<boolean>(false);
  const [includeTip, setIncludeTip] = useState<boolean>(true);
  const [rail, setRail] = useState<string>("DuitNow QR / FPX");
  const [donorName, setDonorName] = useState<string>("Aiman R.");
  const [processing, setProcessing] = useState<boolean>(false);
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);

  const fetchScoreAndLedger = async () => {
    const res = await fetch(`${apiBase}/api/v1/score`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(petProfile),
    });
    const json = await res.json();
    setData(json);
    setSelectedAsk(json.ml_inference.recommended_ask_rm);

    const ledRes = await fetch(`${apiBase}/api/v1/ledger/${petProfile.pet_id}`);
    setLedger(await ledRes.json());
  };

  useEffect(() => {
    fetchScoreAndLedger();
  }, [JSON.stringify(petProfile)]);

  const handleSponsorClick = async () => {
    if (!data) return;
    setProcessing(true);
    setReceiptMsg(null);
    try {
      const tip = includeTip ? Math.round(selectedAsk * 0.05 * 100) / 100 : 0;
      const createRes = await fetch(`${apiBase}/api/v1/checkout/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pet_id: petProfile.pet_id,
          donor_name: donorName || "Anonymous Friend",
          amount_rm: selectedAsk,
          platform_tip_rm: tip,
          payment_rail: rail,
          is_recurring: isRecurring,
          brand_match_eligible: data.ml_inference.brand_match_2x_active,
        }),
      });
      const checkout = await createRes.json();

      // Simulate instant payment gateway callback (ToyyibPay / FPX / Stripe)
      const hookRes = await fetch(`${apiBase}/api/v1/webhooks/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pledge_id: checkout.pledge_id,
          status: "PAID",
          provider_ref: `SIM_${Date.now()}`,
        }),
      });
      const hookJson = await hookRes.json();

      setData((prev: any) => ({ ...prev, campaign: hookJson.campaign }));
      const ledRes = await fetch(`${apiBase}/api/v1/ledger/${petProfile.pet_id}`);
      setLedger(await ledRes.json());

      const matched = checkout.brand_match_reserved_rm;
      setReceiptMsg(
        matched > 0
          ? `Thank you! RM ${selectedAsk} + RM ${matched} Pet-Brand Bounty unlocked via ${rail}.`
          : `Thank you! RM ${selectedAsk} sent 100% directly to ${petProfile.pet_name}'s rescuer.`
      );
    } finally {
      setProcessing(false);
    }
  };

  if (!data) {
    return <div style={{ padding: 16, fontFamily: "sans-serif" }}>Loading Smart Sponsor AI...</div>;
  }

  const { ml_inference: ml, campaign } = data;
  const totalFunded = campaign.raised_rm + campaign.brand_matched_rm;
  const pct = Math.min(100, Math.round((totalFunded / campaign.goal_rm) * 100));

  return (
    <div
      style={{
        maxWidth: 420,
        border: "1px solid #e2e8f0",
        borderRadius: 14,
        padding: 18,
        fontFamily: "system-ui, -apple-system, sans-serif",
        backgroundColor: "#ffffff",
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.06)",
      }}
    >
      {/* Urgency & Trust Badges */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: "3px 8px",
            borderRadius: 99,
            background: ml.long_stay_probability >= 0.65 ? "#fee2e2" : "#fef3c7",
            color: ml.long_stay_probability >= 0.65 ? "#b91c1c" : "#92400e",
          }}
        >
          {ml.urgency_tier} ({Math.round(ml.long_stay_probability * 100)}% Long-Stay Risk)
        </span>

        {ml.verified_fair_cost ? (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "3px 8px",
              borderRadius: 99,
              background: "#dcfce7",
              color: "#15803d",
            }}
          >
            ✓ Verified Fair Cost
          </span>
        ) : (
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "3px 8px",
              borderRadius: 99,
              background: "#f1f5f9",
              color: "#475569",
            }}
          >
            Cost Under Review (Match Paused)
          </span>
        )}
      </div>

      <h3 style={{ margin: "4px 0 2px", fontSize: 17, color: "#0f172a" }}>
        Sponsor {petProfile.pet_name}
      </h3>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: "#475569" }}>
        Milestone: <strong>{ml.milestone_label}</strong>
      </p>

      {/* Progress Bar */}
      <div style={{ background: "#e2e8f0", borderRadius: 99, height: 10, overflow: "hidden" }}>
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: "linear-gradient(90deg, #16a34a, #22c55e)",
            transition: "width 0.4s ease",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 12,
          marginTop: 6,
          color: "#334155",
        }}
      >
        <span>
          <strong>RM {totalFunded.toFixed(0)}</strong> raised of RM {campaign.goal_rm.toFixed(0)}
        </span>
        <span>{campaign.donor_count} sponsors</span>
      </div>

      {/* Brand Match Banner */}
      {ml.brand_match_2x_active && (
        <div
          style={{
            marginTop: 10,
            padding: "8px 10px",
            borderRadius: 8,
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            fontSize: 12,
            color: "#1e40af",
          }}
        >
          🎁 <strong>2x Pet-Brand Bounty Active:</strong> Local pet nutrition sponsors match your
          gift RM-for-RM to help overlooked pets!
        </div>
      )}

      {/* Frequency Toggle */}
      <div style={{ display: "flex", gap: 6, marginTop: 14 }}>
        <button
          onClick={() => setIsRecurring(false)}
          style={{
            flex: 1,
            padding: "6px 0",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: !isRecurring ? "#0f172a" : "#fff",
            color: !isRecurring ? "#fff" : "#334155",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          One-Time Gift
        </button>
        <button
          onClick={() => setIsRecurring(true)}
          style={{
            flex: 1,
            padding: "6px 0",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            background: isRecurring ? "#0f172a" : "#fff",
            color: isRecurring ? "#fff" : "#334155",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Monthly Virtual Foster
        </button>
      </div>

      {/* ML Dynamic Ask Buttons */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginTop: 10 }}>
        {ml.candidate_asks_rm.map((ask: number) => {
          const isRec = ask === ml.recommended_ask_rm;
          const isSel = ask === selectedAsk;
          return (
            <button
              key={ask}
              onClick={() => setSelectedAsk(ask)}
              style={{
                position: "relative",
                padding: "10px 6px",
                borderRadius: 10,
                border: isSel ? "2px solid #16a34a" : "1px solid #cbd5e1",
                background: isSel ? "#f0fdf4" : "#fff",
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 14,
                color: "#0f172a",
              }}
            >
              RM {ask}
              {isRec && (
                <span
                  style={{
                    display: "block",
                    fontSize: 9,
                    fontWeight: 700,
                    color: "#15803d",
                    marginTop: 2,
                  }}
                >
                  AI PICK
                </span>
              )}
            </button>
          );
        }) }
      </div>

      {/* Payment Rail & Optional Tip */}
      <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
        <input
          value={donorName}
          onChange={(e) => setDonorName(e.target.value)}
          placeholder="Your name"
          style={{
            flex: 1,
            padding: "7px 10px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            fontSize: 12,
          }}
        />
        <select
          value={rail}
          onChange={(e) => setRail(e.target.value)}
          style={{
            padding: "7px 8px",
            borderRadius: 8,
            border: "1px solid #cbd5e1",
            fontSize: 12,
          }}
        >
          <option value="DuitNow QR / FPX">DuitNow QR / FPX</option>
          <option value="ToyyibPay Sandbox">ToyyibPay Sandbox</option>
          <option value="Stripe Card (Test)">Stripe Card (Test)</option>
        </select>
      </div>

      <button
        onClick={handleSponsorClick}
        disabled={processing}
        style={{
          width: "100%",
          marginTop: 12,
          padding: "11px 0",
          borderRadius: 10,
          border: "none",
          background: "#16a34a",
          color: "#fff",
          fontWeight: 700,
          fontSize: 14,
          cursor: "pointer",
        }}
      >
        {processing
          ? "Simulating Gateway Webhook..."
          : `Sponsor RM ${selectedAsk}${isRecurring ? "/mo" : ""} Now`}
      </button>

      {receiptMsg && (
        <div
          style={{
            marginTop: 10,
            padding: 8,
            borderRadius: 8,
            background: "#dcfce7",
            color: "#166534",
            fontSize: 12,
          }}
        >
          {receiptMsg}
        </div>
      )}

      {/* Live Transparent Ledger */}
      {ledger.length > 0 && (
        <div style={{ marginTop: 14, borderTop: "1px solid #f1f5f9", paddingTop: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
            RECENT VERIFIED SPONSORSHIPS
          </div>
          {ledger.slice(0, 3).map((item, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                color: "#334155",
                padding: "3px 0",
              }}
            >
              <span>
                {item.donor_name} ({item.payment_rail})
              </span>
              <span>
                RM {item.amount_rm}
                {item.brand_match_rm > 0 ? ` + RM ${item.brand_match_rm} Match` : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
