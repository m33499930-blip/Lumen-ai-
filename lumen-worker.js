// Lumen AI backend (Cloudflare Worker)
// Variables to set in Cloudflare: AI_URL, AI_MODEL (text), AI_KEY (optional, as Secret)
// Optional: IMG_BASE (default Pollinations image endpoint), ALLOWED_ORIGIN

export default {
  async fetch(req, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
    };
    const json = (o) => new Response(JSON.stringify(o), {
      headers: { ...cors, "Content-Type": "application/json" }
    });
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });

    const u = new URL(req.url);
    try {
      // Image proxy: the key stays on the server
      if (u.pathname === "/img") {
        const base = env.IMG_BASE || "https://gen.pollinations.ai/image/";
        const p = (u.searchParams.get("p") || "").slice(0, 500);
        const r = await fetch(base + encodeURIComponent(p), {
          headers: env.AI_KEY ? { Authorization: "Bearer " + env.AI_KEY } : {}
        });
        return new Response(r.body, {
          status: r.status,
          headers: { ...cors, "Content-Type": r.headers.get("Content-Type") || "image/jpeg" }
        });
      }

      if (req.method !== "POST") return new Response("Lumen AI backend is running", { headers: cors });

      const b = await req.json();
      const msgs = Array.isArray(b.messages) ? b.messages.slice(-20) : [];

      if (b.mode === "image") {
        const last = [...msgs].reverse().find((m) => m.role === "user");
        const p = last ? String(last.content).slice(0, 500) : "";
        return json({ image: u.origin + "/img?p=" + encodeURIComponent(p) });
      }

      const r = await fetch(env.AI_URL, {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, env.AI_KEY ? { Authorization: "Bearer " + env.AI_KEY } : {}),
        body: JSON.stringify({ model: env.AI_MODEL, messages: msgs })
      });
      const d = await r.json().catch(() => ({}));
      const reply = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
      return json({ reply: reply || "AI provider error: " + ((d.error && d.error.message) || r.status) });
    } catch (e) {
      return json({ reply: "Backend error: " + e.message });
    }
  }
};
