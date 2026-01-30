import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = path.join(__dirname, "..", "public", "avatars");
const API_TOKEN = process.env.REPLICATE_API_TOKEN;

if (!API_TOKEN) {
  console.error("REPLICATE_API_TOKEN not set");
  process.exit(1);
}

const avatars = [
  { name: "knight", prompt: "epic fantasy knight portrait, full plate armor, glowing sword, dark castle background, dramatic lighting, RPG game character art, stylized digital painting, upper body shot" },
  { name: "survivor", prompt: "post-apocalyptic survivor portrait, centered face visible, tactical vest, scars, ruined city background, gritty atmosphere, RPG game character art, stylized digital painting, head and shoulders portrait shot, face clearly visible" },
  { name: "archer", prompt: "dark fantasy ranger portrait, leather armor, longbow, enchanted forest background, mystical lighting, RPG game character art, stylized digital painting, upper body shot" },
  { name: "healer", prompt: "fantasy battle mage healer portrait, ornate white and gold robes, glowing magical staff, arcane energy, cathedral background, RPG game character art, stylized digital painting, upper body shot" },
  { name: "ninja", prompt: "shadow assassin ninja portrait, dark outfit, katana, glowing red eyes, moonlit rooftop background, RPG game character art, stylized digital painting, upper body shot" },
  { name: "astronaut", prompt: "sci-fi space marine portrait, futuristic armor, helmet visor, spaceship interior background, neon lighting, RPG game character art, stylized digital painting, upper body shot" },
  { name: "zombie", prompt: "undead warrior portrait, glowing green eyes, dark armor, necromantic energy, graveyard background, RPG game character art, stylized digital painting, upper body shot, cool not scary" },
  { name: "robot", prompt: "advanced combat android portrait, sleek metallic body, glowing blue core, cyberpunk city background, neon lights, RPG game character art, stylized digital painting, upper body shot" },
];

async function createPrediction(prompt) {
  const res = await fetch("https://api.replicate.com/v1/models/black-forest-labs/flux-schnell/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: {
        prompt,
        aspect_ratio: "1:1",
        num_outputs: 1,
        output_format: "png",
        output_quality: 90,
      },
    }),
  });
  return res.json();
}

async function pollPrediction(id) {
  while (true) {
    const res = await fetch(`https://api.replicate.com/v1/predictions/${id}`, {
      headers: { Authorization: `Bearer ${API_TOKEN}` },
    });
    const data = await res.json();

    if (data.status === "succeeded") return data.output;
    if (data.status === "failed" || data.status === "canceled") {
      throw new Error(`Prediction ${id} ${data.status}: ${data.error || "unknown"}`);
    }

    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function downloadImage(url, filepath) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(filepath, buffer);
}

async function generateOne(avatar) {
  const filepath = path.join(OUTPUT_DIR, `${avatar.name}.png`);

  if (fs.existsSync(filepath)) {
    console.log(`[skip] ${avatar.name}.png already exists`);
    return;
  }

  process.stdout.write(`[gen] ${avatar.name}`);
  const prediction = await createPrediction(avatar.prompt);

  if (prediction.error) {
    console.error(` FAILED: ${prediction.error}`);
    return;
  }

  const output = await pollPrediction(prediction.id);
  const imageUrl = Array.isArray(output) ? output[0] : output;
  await downloadImage(imageUrl, filepath);
  console.log(` -> saved ${avatar.name}.png`);
}

// Run 2 at a time to avoid rate limits
async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Generating ${avatars.length} avatars to ${OUTPUT_DIR}\n`);

  for (let i = 0; i < avatars.length; i += 2) {
    const batch = avatars.slice(i, i + 2);
    await Promise.all(batch.map(generateOne));
  }

  console.log("\nDone!");
}

main().catch(console.error);
