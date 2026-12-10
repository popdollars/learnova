import { useState } from "react";

export default function QuickTest() {
  const [test, setTest] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState<any>({});

  const generateTest = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ai/generate-test`, {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      const data = await res.json();
      if (data.success) setTest(data.test);
      else alert(data.message);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="page-head"><h1>Generating your test... 🧠</h1></div>;

  if (!test) {
    return (
      <div className="page-head">
        <h1>Quick Test</h1>
        <p>Generate a custom test based on your latest uploaded document.</p>
        <button className="btn" onClick={generateTest} style={{ marginTop: 20 }}>
          Generate Dynamic Test
        </button>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Your Dynamic Test</h1>
      
      <div style={{ display: "flex", flexDirection: "column", gap: "20px", marginTop: "20px" }}>
        {test.mcqs?.map((mcq: any, i: number) => (
          <div key={i} className="card">
            <h3>{i + 1}. {mcq.q}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "16px" }}>
              {mcq.options.map((opt: string, j: number) => (
                <button
                  key={j}
                  className={`option ${answers[i] === opt ? "correct" : ""}`}
                  onClick={() => setAnswers({ ...answers, [i]: opt })}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        ))}

        {test.typed?.map((tq: any, i: number) => (
          <div key={`typed-${i}`} className="card">
            <h3>{test.mcqs.length + i + 1}. {tq.q}</h3>
            <textarea
              placeholder="Type your answer here..."
              style={{ width: "100%", minHeight: "100px", marginTop: "16px", padding: "16px", borderRadius: "12px", border: "1px solid var(--line)", background: "var(--background)" }}
            />
          </div>
        ))}
      </div>

      <button className="btn" style={{ marginTop: "20px" }}>Submit Test</button>
    </div>
  );
}
