const OpenAI = require("openai");

async function callChatLLM({
  apiKey,
  model,
  system,
  user,
  temperature = 0.2,
}) {
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing");
  const client = new OpenAI({ apiKey });

  const resp = await client.chat.completions.create({
    model,
    temperature,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });

  return resp.choices?.[0]?.message?.content?.trim() || "";
}

module.exports = {
  callChatLLM,
};

