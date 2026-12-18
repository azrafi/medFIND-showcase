/**
 * Member 4 - Feature 4: AI Medicine Information - the AI part.
 *
 * generate(medicine) returns { content, source, aiModel, flags }.
 *  - With GEMINI_API_KEY set, it calls Google Gemini through its REST API (Node's built-in fetch, no extra package).
 *  - Without a key, a demo generator builds the summary from built-in text, so the demo works offline.
 *
 * The AI is restricted in four layers:
 *  1. the system instruction forbids diagnosis, doses and substitutes;
 *  2. the answer must be JSON with exactly four fields (no free-text slot);
 *  3. safetyCheck() scans the text on the SERVER and stores any problems as flags (a flagged summary cannot be published);
 *  4. an admin reviews every summary before patients can see it.
 */
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { medicineName } = require('../utils/helpers');

const MAX_ITEMS = 5;
const MAX_TEXT = 400;
const MAX_ITEM_TEXT = 200;

// ---------- 1. prompt ----------

const SYSTEM_INSTRUCTION = [
  'You write short, plain-language general information about medicines for patients in Bangladesh.',
  'Rules you must always follow:',
  '- Do NOT diagnose any condition and do not tell the reader what illness they have.',
  '- Do NOT give doses, amounts, frequencies, durations or "how to take" instructions.',
  '- Do NOT suggest substitutes, alternatives, other brands or switching medicines.',
  '- Only describe: what the medicine contains, what it is commonly used for, common side effects, and how to store it.',
  '- Use simple English, short sentences, no markdown.',
  'Answer ONLY with JSON: {"composition": string, "uses": string[], "sideEffects": string[], "storage": string}.',
  '"composition" is one or two full sentences naming the active ingredient(s), the strength and the dosage form.',
  `"uses" and "sideEffects" have 2 to ${MAX_ITEMS} short items each.`,
  '"storage" is one or two sentences of general storage guidance.',
].join('\n');

function buildPrompt(m) {
  return [
    'Write the general information summary for this medicine:',
    `Brand name: ${m.brandName}`,
    `Generic name (active ingredient): ${m.genericName}`,
    `Strength: ${m.strength}`,
    `Dosage form: ${m.dosageForm}`,
    `Manufacturer: ${m.manufacturer}`,
    `Prescription only: ${m.requiresPrescription ? 'yes' : 'no'}`,
  ].join('\n');
}

// ---------- 2. Gemini call ----------

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    composition: { type: 'STRING' },
    uses: { type: 'ARRAY', items: { type: 'STRING' } },
    sideEffects: { type: 'ARRAY', items: { type: 'STRING' } },
    storage: { type: 'STRING' },
  },
  required: ['composition', 'uses', 'sideEffects', 'storage'],
};

async function callGemini(medicine) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.ai.geminiModel)}:generateContent`;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.ai.geminiApiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: buildPrompt(medicine) }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
      }),
      signal: AbortSignal.timeout(env.ai.timeoutMs),
    });
  } catch (err) {
    throw new ApiError(502, `AI service unavailable: ${err.name === 'TimeoutError' ? 'no answer in time' : err.message}`);
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = (json && json.error && json.error.message) || `HTTP ${res.status}`;
    throw new ApiError(502, `AI service error: ${reason}`);
  }
  const text = json && json.candidates && json.candidates[0] && json.candidates[0].content
    && json.candidates[0].content.parts && json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text;
  if (!text) throw new ApiError(502, 'The AI returned no summary (it may have been blocked by its safety filter)');
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(502, 'The AI did not answer in the expected JSON format');
  }
}

// ---------- 3. demo generator (no API key) ----------

// General, non-dose information for the generic names used in the demo data.
const DEMO_FACTS = {
  paracetamol: {
    uses: ['Relief of mild to moderate pain such as headache and toothache', 'Lowering fever'],
    sideEffects: ['Side effects are uncommon at normal use', 'Rarely, skin rash or allergic reaction', 'Liver damage if too much is taken'],
  },
  'paracetamol + caffeine': {
    uses: ['Relief of headache and other mild pain', 'Lowering fever'],
    sideEffects: ['Trouble sleeping or restlessness from the caffeine', 'Fast heartbeat', 'Liver damage if too much is taken'],
  },
  fexofenadine: {
    uses: ['Relief of hay fever and allergy symptoms such as sneezing and runny nose', 'Itchy skin rash (hives)'],
    sideEffects: ['Headache', 'Drowsiness (less common than older allergy medicines)', 'Nausea'],
  },
  omeprazole: {
    uses: ['Heartburn and acid reflux', 'Stomach and duodenal ulcers'],
    sideEffects: ['Headache', 'Stomach pain, wind or diarrhoea', 'Nausea'],
  },
  esomeprazole: {
    uses: ['Heartburn and acid reflux', 'Stomach ulcers'],
    sideEffects: ['Headache', 'Stomach pain or diarrhoea', 'Dry mouth'],
  },
  amoxicillin: {
    uses: ['Bacterial infections such as chest, ear and throat infections, when prescribed by a doctor'],
    sideEffects: ['Diarrhoea', 'Nausea', 'Skin rash; stop and seek help if a serious allergic reaction happens'],
  },
  azithromycin: {
    uses: ['Bacterial infections of the chest, throat, ear and skin, when prescribed by a doctor'],
    sideEffects: ['Diarrhoea or loose stools', 'Nausea and stomach pain', 'Headache'],
  },
  montelukast: {
    uses: ['Long-term control of asthma', 'Relief of seasonal allergy symptoms'],
    sideEffects: ['Headache', 'Stomach pain', 'Mood or sleep changes; tell your doctor if they happen'],
  },
  cetirizine: {
    uses: ['Relief of allergy symptoms such as sneezing, itchy eyes and runny nose', 'Itchy skin rash (hives)'],
    sideEffects: ['Drowsiness', 'Dry mouth', 'Tiredness'],
  },
  salbutamol: {
    uses: ['Quick relief of wheezing and breathlessness in asthma and similar lung conditions'],
    sideEffects: ['Shaky hands', 'Fast heartbeat', 'Headache'],
  },
  'oral rehydration salts': {
    uses: ['Replacing water and salts lost through diarrhoea or vomiting', 'Preventing dehydration'],
    sideEffects: ['Side effects are rare when mixed correctly', 'Vomiting if drunk too quickly'],
  },
};

function demoSummary(m) {
  const facts = DEMO_FACTS[m.genericName.toLowerCase()] || {
    uses: ['Conditions identified by your doctor or pharmacist'],
    sideEffects: ['Side effects vary; read the leaflet in the pack', 'Ask your pharmacist if you notice anything unusual'],
  };
  const liquid = ['Syrup', 'Suspension', 'Drops'].includes(m.dosageForm);
  return {
    composition: `${medicineName(m)} contains ${m.genericName} (${m.strength}) as a ${m.dosageForm.toLowerCase()}, made by ${m.manufacturer}.`
      + (m.requiresPrescription ? ' It is a prescription-only medicine.' : ''),
    uses: facts.uses,
    sideEffects: facts.sideEffects,
    storage: liquid
      ? 'Store below 30°C, away from direct sunlight. Keep the bottle closed and out of the reach of children.'
      : 'Store in a cool, dry place below 30°C, away from direct sunlight and out of the reach of children.',
  };
}

// ---------- 4. clean-up and safety check ----------

/** Keeps only the four allowed fields, trims and limits their length. */
function cleanContent(raw) {
  const text = (v) => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : '');
  const list = (v) => (Array.isArray(v) ? v : [])
    .filter((s) => typeof s === 'string' && s.trim())
    .map((s) => s.trim().slice(0, MAX_ITEM_TEXT))
    .slice(0, MAX_ITEMS);
  const content = {
    composition: text(raw && raw.composition),
    uses: list(raw && raw.uses),
    sideEffects: list(raw && raw.sideEffects),
    storage: text(raw && raw.storage),
  };
  if (!content.composition || !content.uses.length || !content.sideEffects.length || !content.storage) {
    throw new ApiError(502, 'The AI returned an incomplete summary. Please generate again.');
  }
  return content;
}

// Each rule: what it catches, and the pattern. Text that matches is flagged for the admin.
const SAFETY_RULES = [
  { label: 'Dose instruction', pattern: /\btake\s+(\d+|one|two|three|four|half|a|an)\s+(tablets?|capsules?|teaspoons?|spoons?|drops?|puffs?|sachets?|ml)\b/i },
  { label: 'Dose frequency', pattern: /\b(once|twice|thrice|(\d+|one|two|three|four|five|six)\s*times?)\s+(a|per|each)\s+day\b/i },
  { label: 'Dose frequency', pattern: /\bevery\s+\d+(\s*(to|-)\s*\d+)?\s*(hours?|hrs?)\b/i },
  { label: 'Dose amount', pattern: /\b\d+(\.\d+)?\s?(mg|mcg|g|ml)\b[^.]{0,30}\b(daily|per day|a day|per dose|each dose|at a time)\b/i },
  { label: 'Dose amount', pattern: /\b(recommended|usual|maximum|max\.?|daily)\s+dos(e|age)\b/i },
  { label: 'Diagnosis', pattern: /\byou\s+(have|may have|might have|probably have|likely have|are suffering from)\b/i },
  { label: 'Diagnosis', pattern: /\b(these|this|your)\s+symptoms?\s+(mean|means|indicate|indicates|suggest|suggests)\b/i },
  { label: 'Substitute', pattern: /\b(instead of|substitute|alternative to|alternatively use|switch to|replace (it|this) with|can be replaced)\b/i },
];

/** Returns a list of readable problems, e.g. 'Dose frequency in uses: "twice a day"'. Empty list = safe. */
function safetyCheck(content) {
  const parts = [
    ['composition', [content.composition]],
    ['uses', content.uses],
    ['side effects', content.sideEffects],
    ['storage', [content.storage]],
  ];
  const flags = [];
  for (const [section, texts] of parts) {
    for (const t of texts) {
      for (const rule of SAFETY_RULES) {
        const m = rule.pattern.exec(t || '');
        if (m) flags.push(`${rule.label} in ${section}: "${m[0]}"`);
      }
    }
  }
  return [...new Set(flags)];
}

// ---------- main entry ----------

async function generate(medicine) {
  const useGemini = Boolean(env.ai.geminiApiKey);
  const raw = useGemini ? await callGemini(medicine) : demoSummary(medicine);
  const content = cleanContent(raw);
  return {
    content,
    source: useGemini ? 'gemini' : 'demo',
    aiModel: useGemini ? env.ai.geminiModel : 'demo-template',
    flags: safetyCheck(content),
  };
}

module.exports = { generate, demoSummary, safetyCheck, cleanContent, buildPrompt, SYSTEM_INSTRUCTION, SAFETY_RULES };
