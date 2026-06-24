import { useState, useEffect, useRef } from "react";

// ─── PALETTE ─────────────────────────────────────────────────
const C = {
  bg: "#0A0A0A", surface: "#141414", surfaceHigh: "#1E1E1E",
  border: "#2A2A2A", accent: "#E8FF47", accentDim: "#E8FF4720",
  red: "#FF4444", green: "#22C55E", blue: "#3B82F6",
  orange: "#F97316", muted: "#555", text: "#F0F0F0", textDim: "#888",
};

// ─── USER PROFILE ────────────────────────────────────────────
const USER = {
  name: "Swan", age: 21, weight: 80, bodyFat: 18.3, fatMass: 14.9,
  leanMass: 65.1, bmr: 1979, tdee: 2700, phaseAngle: 6.9, bmi: 25.7,
  trainingMonths: 2.5, goal: "recomp",
  // early adapter: progress after 1 session of 2+ RIR (vs standard 2)
  progressionSessions: 1,
};

// Seed 1RMs — realistic estimates for 80kg male, 2-3 months training
// Overwritten immediately when real sets are logged
const SEED_1RMS = {
  "Barbell Bench Press":        { value: 72.5,  seeded: true },
  "Incline Dumbbell Press":     { value: 52.5,  seeded: true },
  "Seated Shoulder Press":      { value: 55.0,  seeded: true },
  "Close-Grip Bench Press":     { value: 60.0,  seeded: true },
  "Lat Pulldown":               { value: 70.0,  seeded: true },
  "Seated Cable Row":           { value: 67.5,  seeded: true },
  "Chest-Supported Row":        { value: 60.0,  seeded: true },
  "Dumbbell Row":               { value: 40.0,  seeded: true },
  "Barbell Bicep Curl":         { value: 37.5,  seeded: true },
  "Hammer Curl":                { value: 25.0,  seeded: true },
  "Incline Dumbbell Curl":      { value: 17.5,  seeded: true },
  "Cable Tricep Pushdown":      { value: 32.5,  seeded: true },
  "Overhead Tricep Extension":  { value: 27.5,  seeded: true },
  "Cable Chest Fly":            { value: 22.5,  seeded: true },
  "Dumbbell Lateral Raise":     { value: 15.0,  seeded: true },
  "Face Pull":                  { value: 22.5,  seeded: true },
  "Straight-Arm Pulldown":      { value: 27.5,  seeded: true },
  "Cable Rear Delt Fly":        { value: 12.5,  seeded: true },
};
// Add date to all seeds
Object.keys(SEED_1RMS).forEach(k => { (SEED_1RMS as any)[k].date = new Date().toISOString(); });

// ─── STORAGE ─────────────────────────────────────────────────
const DB_KEY = "swan_strength_v2";
const loadDB = () => { try { const r = localStorage.getItem(DB_KEY); return r ? JSON.parse(r) : null; } catch { return null; } };
const saveDB = (db) => { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch {} };
const defaultDB = () => ({
  oneRMs: { ...SEED_1RMS },
  sessions: [], bodyLog: [],
  sessionCount: 0, setupComplete: false,
  setupProgress: {}, // { exerciseName: { value, date } } — tracks which have been confirmed in setup
  earlyPhase: true,  // first 8 weeks — aggressive progression
  weeklySessionCount: 0, lastWeekReset: new Date().toISOString(),
});

// ─── FORMULAS ────────────────────────────────────────────────
const epley    = (w, r) => r === 1 ? w : Math.round(w * (1 + r / 30) * 10) / 10;
const working  = (orm, pct) => Math.round((orm * pct / 100) / 2.5) * 2.5;
const rampSets = (w) => !w || w <= 20 ? [] : [
  { weight: Math.max(20, Math.round(w * 0.40 / 2.5) * 2.5), reps: 10, note: "Bar speed — feel the groove" },
  { weight: Math.round(w * 0.65 / 2.5) * 2.5,               reps: 5,  note: "Controlled, no grind"        },
  { weight: Math.round(w * 0.85 / 2.5) * 2.5,               reps: 2,  note: "Prime CNS — rest 2 min after"},
];

// ─── EXERCISE LIBRARY ────────────────────────────────────────
const LIB = {
  "Barbell Bench Press":        { group:"push", muscle:"Chest",           compound:true  },
  "Incline Dumbbell Press":     { group:"push", muscle:"Upper Chest",     compound:true  },
  "Seated Shoulder Press":      { group:"push", muscle:"Shoulders",       compound:true  },
  "Close-Grip Bench Press":     { group:"push", muscle:"Triceps/Chest",   compound:true  },
  "Dumbbell Lateral Raise":     { group:"push", muscle:"Side Delts",      compound:false },
  "Cable Chest Fly":            { group:"push", muscle:"Chest",           compound:false },
  "Cable Tricep Pushdown":      { group:"push", muscle:"Triceps",         compound:false },
  "Overhead Tricep Extension":  { group:"push", muscle:"Triceps",         compound:false },
  "Lat Pulldown":               { group:"pull", muscle:"Lats",            compound:true  },
  "Seated Cable Row":           { group:"pull", muscle:"Mid Back",        compound:true  },
  "Chest-Supported Row":        { group:"pull", muscle:"Mid Back",        compound:true  },
  "Dumbbell Row":               { group:"pull", muscle:"Lats",            compound:true  },
  "Face Pull":                  { group:"pull", muscle:"Rear Delts",      compound:false },
  "Barbell Bicep Curl":         { group:"pull", muscle:"Biceps",          compound:false },
  "Hammer Curl":                { group:"pull", muscle:"Biceps/Forearms", compound:false },
  "Incline Dumbbell Curl":      { group:"pull", muscle:"Biceps",          compound:false },
  "Straight-Arm Pulldown":      { group:"pull", muscle:"Lats",            compound:false },
  "Cable Rear Delt Fly":        { group:"pull", muscle:"Rear Delts",      compound:false },
  "Hip Thrust":                 { group:"lower", muscle:"Glutes",         compound:true,  kneeSafe:true },
  "Seated Calf Raise":          { group:"lower", muscle:"Calves",         compound:false, kneeSafe:true },
  "Cable Crunch":               { group:"abs",   muscle:"Abs",            compound:false },
  "Hanging Knee Raise":         { group:"abs",   muscle:"Lower Abs",      compound:false },
  "Ab Wheel Rollout":           { group:"abs",   muscle:"Core",           compound:false },
  "Pallof Press":               { group:"abs",   muscle:"Obliques",       compound:false },
  "Dead Bug":                   { group:"abs",   muscle:"Core",           compound:false },
};

// ─── SETUP — 1RM CONFIRMATION ORDER ──────────────────────────
// Per-exercise: starting suggestion, ramp ladder, and the exact decision rule
const EXERCISE_PROTOCOL = {
  "Barbell Bench Press": {
    start: 40, ladder: [40,55,65,75,82.5,90], unit:"kg",
    tip: "Grip just wider than shoulder-width. Bar touches low chest, elbows at ~45°. If you get 5 and couldn't do a 6th with clean form — that's your number.",
  },
  "Incline Dumbbell Press": {
    start: 16, ladder: [16,20,24,28,32,36], unit:"kg per hand",
    tip: "Bench at 30-45°. Dumbbells at chest height, palms facing forward. Control the descent — 2 seconds down.",
  },
  "Seated Shoulder Press": {
    start: 30, ladder: [30,40,50,57.5,65,72.5], unit:"kg",
    tip: "Bar from rack or smith machine. Press straight up, don't flare elbows excessively. Stop when 5 reps is a genuine grind.",
  },
  "Dumbbell Lateral Raise": {
    start: 8, ladder: [8,10,12,14,16,18], unit:"kg per hand",
    tip: "Slight bend in elbow. Raise to shoulder height only — no shrugging. Use 8 reps here not 5, laterals don't suit very heavy.",
  },
  "Cable Tricep Pushdown": {
    start: 15, ladder: [15,20,25,30,35,40], unit:"kg stack",
    tip: "Elbows pinned to sides throughout. Full extension at bottom. Use 8 reps as your test set — tricep isolation doesn't need to go to 5.",
  },
  "Lat Pulldown": {
    start: 40, ladder: [40,50,60,67.5,75,82.5], unit:"kg",
    tip: "Wide overhand grip. Pull to upper chest, lean back slightly. Squeeze the lats at the bottom. 5 clean reps with full range of motion.",
  },
  "Chest-Supported Row": {
    start: 40, ladder: [40,50,60,70,77.5,85], unit:"kg",
    tip: "Chest on pad, neutral grip. Pull elbows back and squeeze — don't swing or use momentum. Control the return.",
  },
  "Face Pull": {
    start: 10, ladder: [10,15,20,25,30,35], unit:"kg stack",
    tip: "Cable at forehead height. Pull to face, elbows high and wide. External rotation at the end. Use 12 reps as your test — this is a health exercise, not a max lift.",
  },
  "Barbell Bicep Curl": {
    start: 20, ladder: [20,25,30,35,40,45], unit:"kg",
    tip: "Shoulder-width underhand grip. Elbows pinned to sides. No swinging. 5 reps where the last one is tough but form stays clean.",
  },
  "Hammer Curl": {
    start: 12, ladder: [12,14,16,18,20,22], unit:"kg per hand",
    tip: "Neutral grip (thumbs up). Curl to shoulder, slow return. Alternate arms or do both together — same protocol either way.",
  },
  "Close-Grip Bench Press": {
    start: 40, ladder: [40,50,60,67.5,75,82.5], unit:"kg",
    tip: "Hands shoulder-width (not ultra-narrow). Same as bench but elbows tucked closer to body. Triceps do the work.",
  },
  "Cable Chest Fly": {
    start: 10, ladder: [10,14,18,22,26,30], unit:"kg per side",
    tip: "Cables at chest height, slight forward lean. Wide arc, slight bend in elbows throughout. Squeeze in the middle. 10 reps as your test.",
  },
  "Overhead Tricep Extension": {
    start: 15, ladder: [15,20,25,30,35,40], unit:"kg",
    tip: "Cable or dumbbell overhead. Keep elbows close to head. Full stretch at the top, full extension at the bottom. 8 reps as test.",
  },
  "Cable Rear Delt Fly": {
    start: 7.5, ladder: [7.5,10,12.5,15,17.5,20], unit:"kg per side",
    tip: "Cables crossed at chest height, one in each hand. Pull wide and back, pinch shoulder blades. 12 reps — this is a health movement, light is fine.",
  },
  "Seated Cable Row": {
    start: 40, ladder: [40,52.5,62.5,72.5,80,87.5], unit:"kg",
    tip: "Neutral grip handle. Sit tall, pull to lower chest, squeeze the back at the end. Don't rock. 5 clean reps.",
  },
  "Dumbbell Row": {
    start: 20, ladder: [20,24,28,32,36,40], unit:"kg",
    tip: "Knee and hand on bench. Pull elbow straight up past your hip — think elbow, not hand. Full stretch at the bottom. 5 reps per side.",
  },
  "Incline Dumbbell Curl": {
    start: 10, ladder: [10,12,14,16,18,20], unit:"kg per hand",
    tip: "Bench at 45°. Arms hang straight down. Curl without swinging — the incline removes any cheat. 8 reps as test, this isolates hard.",
  },
  "Straight-Arm Pulldown": {
    start: 15, ladder: [15,20,25,30,35,40], unit:"kg",
    tip: "Cable high, arms straight throughout — no bending at elbow. Pull down to hips using lats only. 10 reps as test.",
  },
};

const SETUP_GROUPS = [
  {
    session: "Push A (Day 1)",
    tag: "push",
    exercises: ["Barbell Bench Press","Incline Dumbbell Press","Seated Shoulder Press","Dumbbell Lateral Raise","Cable Tricep Pushdown"],
  },
  {
    session: "Pull A (Day 2)",
    tag: "pull",
    exercises: ["Lat Pulldown","Chest-Supported Row","Face Pull","Barbell Bicep Curl","Hammer Curl"],
  },
  {
    session: "Push B (Day 3)",
    tag: "push",
    exercises: ["Close-Grip Bench Press","Cable Chest Fly","Overhead Tricep Extension","Cable Rear Delt Fly"],
  },
  {
    session: "Pull B (Day 4)",
    tag: "pull",
    exercises: ["Seated Cable Row","Dumbbell Row","Incline Dumbbell Curl","Straight-Arm Pulldown"],
  },
];

// ─── 4-DAY PROGRAM ───────────────────────────────────────────
const TEMPLATES = [
  {
    id:"push-a", name:"Push A", subtitle:"Chest & Triceps", tag:"Push",
    generalWarmup:[
      "5 min rowing machine — steady pace, no sprint",
      "10× shoulder circles each arm, forward + back",
      "10× thoracic rotations each side",
      "10× band pull-aparts (or towel if no band)",
      "15× push-ups — slow descent, feel the chest load",
    ],
    slots:[
      { name:"Barbell Bench Press",       sets:4, repTarget:"5-7",  pct:78, focus:"Strength"    },
      { name:"Incline Dumbbell Press",    sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Seated Shoulder Press",     sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Dumbbell Lateral Raise",    sets:3, repTarget:"12-15",pct:60, focus:"Volume"      },
      { name:"Face Pull",                 sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Cable Tricep Pushdown",     sets:3, repTarget:"10-12",pct:65, focus:"Hypertrophy" },
      { name:"Hip Thrust",               sets:3, repTarget:"10-12",pct:65, focus:"Optional"    },
    ],
    abs:[
      { name:"Cable Crunch",    sets:3, repTarget:"12-15"   },
      { name:"Ab Wheel Rollout",sets:3, repTarget:"8-10"    },
    ],
  },
  {
    id:"pull-a", name:"Pull A", subtitle:"Back Width & Biceps", tag:"Pull",
    generalWarmup:[
      "5 min rowing machine — steady pace",
      "10× shoulder circles each arm",
      "10× scapular retractions — squeeze shoulder blades, hold 2 sec",
      "10× band pull-aparts",
      "10× light lat pulldown — just open up the lats, no load",
    ],
    slots:[
      { name:"Lat Pulldown",          sets:4, repTarget:"6-8",  pct:75, focus:"Strength"    },
      { name:"Chest-Supported Row",   sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Face Pull",             sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Cable Rear Delt Fly",   sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Barbell Bicep Curl",    sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Hammer Curl",           sets:3, repTarget:"10-12",pct:65, focus:"Hypertrophy" },
      { name:"Seated Calf Raise",     sets:3, repTarget:"12-15",pct:60, focus:"Optional"    },
    ],
    abs:[
      { name:"Hanging Knee Raise", sets:3, repTarget:"10-15"    },
      { name:"Pallof Press",       sets:3, repTarget:"10-12 each side" },
    ],
  },
  {
    id:"push-b", name:"Push B", subtitle:"Shoulders & Triceps", tag:"Push",
    generalWarmup:[
      "5 min bike or rowing machine",
      "10× arm circles each direction",
      "10× face pulls with band — prime the rear delts",
      "10× thoracic extensions over foam roller",
      "20× push-ups — go for pace, this is activation not a working set",
    ],
    slots:[
      { name:"Seated Shoulder Press",     sets:4, repTarget:"6-8",  pct:78, focus:"Strength"    },
      { name:"Incline Dumbbell Press",    sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Dumbbell Lateral Raise",    sets:4, repTarget:"12-15",pct:60, focus:"Volume"      },
      { name:"Cable Rear Delt Fly",       sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Cable Chest Fly",           sets:3, repTarget:"12-15",pct:60, focus:"Hypertrophy" },
      { name:"Overhead Tricep Extension", sets:3, repTarget:"10-12",pct:65, focus:"Hypertrophy" },
      { name:"Close-Grip Bench Press",    sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
    ],
    abs:[
      { name:"Cable Crunch", sets:3, repTarget:"15-20"      },
      { name:"Dead Bug",     sets:3, repTarget:"8 each side"},
    ],
  },
  {
    id:"pull-b", name:"Pull B", subtitle:"Back Thickness & Biceps", tag:"Pull",
    generalWarmup:[
      "5 min rowing machine",
      "10× scapular retractions",
      "10× shoulder dislocates with band or broom handle",
      "10× bodyweight hip hinges — feel the hamstring load, not the knee",
      "10× face pulls light — non-negotiable for shoulder longevity",
    ],
    slots:[
      { name:"Seated Cable Row",      sets:4, repTarget:"6-8",  pct:78, focus:"Strength"    },
      { name:"Dumbbell Row",          sets:3, repTarget:"8-10", pct:70, focus:"Hypertrophy" },
      { name:"Straight-Arm Pulldown", sets:3, repTarget:"12-15",pct:60, focus:"Volume"      },
      { name:"Face Pull",             sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Incline Dumbbell Curl", sets:3, repTarget:"10-12",pct:65, focus:"Hypertrophy" },
      { name:"Cable Rear Delt Fly",   sets:3, repTarget:"15-20",pct:55, focus:"Shoulder Health" },
      { name:"Seated Calf Raise",     sets:3, repTarget:"12-15",pct:60, focus:"Optional"    },
    ],
    abs:[
      { name:"Hanging Knee Raise", sets:3, repTarget:"12-15" },
      { name:"Ab Wheel Rollout",   sets:3, repTarget:"8-10"  },
    ],
  },
];

const FOCUS_C = {
  "Strength":"#F97316","Hypertrophy":"#3B82F6","Volume":"#A855F7",
  "Optional":"#555","Core":"#0F766E","Shoulder Health":"#22C55E",
};

// ─────────────────────────────────────────────────────────────
// ROOT
// ─────────────────────────────────────────────────────────────
export default function SwanStrength() {
  const [db, setDB]           = useState(() => loadDB() || defaultDB());
  const [tab, setTab]         = useState("today");
  const [activeSession, setActiveSession] = useState(null);
  const [rotationIdx, setRotationIdx]     = useState(0);
  const [toast, setToast]     = useState(null);

  useEffect(() => saveDB(db), [db]);

  useEffect(() => {
    if (db.sessions.length > 0) {
      const lastId = db.sessions[db.sessions.length - 1].templateId;
      const idx = TEMPLATES.findIndex(t => t.id === lastId);
      setRotationIdx((idx + 1) % TEMPLATES.length);
    }
  }, []);

  // Check early phase — first 8 weeks (~32 sessions across 4 days × 8 weeks)
  useEffect(() => {
    if (db.earlyPhase && db.sessionCount >= 32) {
      setDB(prev => ({ ...prev, earlyPhase: false }));
    }
  }, [db.sessionCount]);

  const showToast = (msg, color = C.accent) => {
    setToast({ msg, color });
    setTimeout(() => setToast(null), 3000);
  };

  const finishSession = (session) => {
    const newMaxes = { ...db.oneRMs };
    session.exercises.forEach(ex => {
      (ex.workingSets || []).forEach(s => {
        const w = parseFloat(s.weight), r = parseInt(s.reps);
        if (w > 0 && r > 0 && s.done) {
          const est = epley(w, r);
          const current = newMaxes[ex.name];
          if (!current || est > current.value) {
            newMaxes[ex.name] = { value: est, date: new Date().toISOString(), seeded: false };
          }
        }
      });
    });

    const flags = {};
    session.exercises.forEach(ex => {
      const rirs = (ex.workingSets || []).filter(s => s.done).map(s => s.rir === "3+" ? 3 : parseInt(s.rir) || 0);
      if (rirs.length === 0) return;
      if (rirs.every(r => r >= 2)) flags[ex.name] = "increase";
      else if (rirs.some(r => r === 0)) flags[ex.name] = "hold";
      else flags[ex.name] = "maintain";
    });

    // check if consecutive sessions warrant increase (early phase = 1 session, standard = 2)
    const progressionFlags = {};
    Object.entries(flags).forEach(([name, flag]) => {
      if (flag === "increase") {
        const prevSessions = db.sessions.slice(-(db.earlyPhase ? 1 : 2));
        const alreadyFlagged = prevSessions.every(s => s.progressionFlags?.[name] === "increase");
        progressionFlags[name] = (alreadyFlagged || db.earlyPhase) ? "increase" : "maintain";
      } else {
        progressionFlags[name] = flag;
      }
    });

    const completed = {
      ...session,
      completedAt: new Date().toISOString(),
      progressionFlags,
      totalVolume: session.exercises.reduce((sum, ex) =>
        sum + (ex.workingSets || []).reduce((s, set) =>
          s + (parseFloat(set.weight)||0) * (parseInt(set.reps)||0), 0), 0),
    };

    const newCount = db.sessionCount + 1;
    setDB(prev => ({ ...prev, sessions: [...prev.sessions, completed], oneRMs: newMaxes, sessionCount: newCount }));
    setActiveSession(null);
    setTab("today");
    showToast("Session saved ✓");
  };

  const getFlag = (exName) => {
    if (db.sessions.length === 0) return null;
    return db.sessions[db.sessions.length - 1].progressionFlags?.[exName] || null;
  };

  const deloadDue = db.sessionCount > 0 && db.sessionCount % 18 === 0;

  if (!db.setupComplete) {
    return <SetupFlow db={db} setDB={setDB} onComplete={() => { setDB(prev => ({ ...prev, setupComplete: true })); setTab("today"); }} />;
  }

  return (
    <div style={{ background:C.bg, minHeight:"100vh", color:C.text, fontFamily:"'Inter',system-ui,sans-serif", maxWidth:480, margin:"0 auto", position:"relative" }}>
      {toast && (
        <div style={{ position:"fixed", top:20, left:"50%", transform:"translateX(-50%)", background:toast.color, color:"#000", fontWeight:700, padding:"10px 20px", borderRadius:12, zIndex:999, fontSize:14, whiteSpace:"nowrap" }}>
          {toast.msg}
        </div>
      )}
      <div style={{ paddingBottom:80 }}>
        {tab==="today"    && !activeSession && <TodayView    db={db} rotationIdx={rotationIdx} setRotationIdx={setRotationIdx} deloadDue={deloadDue} getFlag={getFlag} onStart={s => { setActiveSession(s); setTab("session"); }} />}
        {tab==="session"  && activeSession  && <SessionView  session={activeSession} setSession={setActiveSession} onFinish={finishSession} onCancel={() => { setActiveSession(null); setTab("today"); }} />}
        {tab==="progress" && <ProgressView  db={db} />}
        {tab==="maxes"    && <MaxesView     db={db} setDB={setDB} showToast={showToast} />}
        {tab==="body"     && <BodyView      db={db} setDB={setDB} showToast={showToast} />}
      </div>
      {tab !== "session" && (
        <nav style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", maxWidth:480, width:"100%", background:C.surface, borderTop:`1px solid ${C.border}`, display:"flex", justifyContent:"space-around", padding:"10px 0 14px" }}>
          {[{id:"today",label:"Train",icon:"🏋️"},{id:"progress",label:"Progress",icon:"📈"},{id:"maxes",label:"1RMs",icon:"🏆"},{id:"body",label:"Body",icon:"⚖️"}].map(item => (
            <button key={item.id} onClick={() => setTab(item.id)}
              style={{ background:"none", border:"none", cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:3, color:tab===item.id ? C.accent : C.muted, transition:"color 0.15s" }}>
              <span style={{ fontSize:20 }}>{item.icon}</span>
              <span style={{ fontSize:10, fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase" }}>{item.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// SETUP FLOW
// ─────────────────────────────────────────────────────────────
function SetupFlow({ db, setDB, onComplete }) {
  const [step, setStep]   = useState("welcome"); // welcome | stats | groups | done
  const [groupIdx, setGroupIdx] = useState(0);
  const [exIdx, setExIdx] = useState(0);
  const [testW, setTestW] = useState("");
  const [testR, setTestR] = useState("6");
  const confirmed = db.setupProgress || {};
  const totalEx   = SETUP_GROUPS.reduce((s, g) => s + g.exercises.length, 0);
  const doneEx    = Object.keys(confirmed).length;

  const currentGroup = SETUP_GROUPS[groupIdx];
  const currentEx    = currentGroup?.exercises[exIdx];
  const est = testW && testR ? epley(parseFloat(testW), parseInt(testR)) : null;

  const saveAndNext = () => {
    if (!est) return;
    const newRM = { value: est, date: new Date().toISOString(), seeded: false };
    const newProgress = { ...confirmed, [currentEx]: newRM };
    setDB(prev => ({ ...prev, oneRMs: { ...prev.oneRMs, [currentEx]: newRM }, setupProgress: newProgress }));
    setTestW(""); setTestR("6");
    // advance
    if (exIdx < currentGroup.exercises.length - 1) { setExIdx(exIdx + 1); }
    else if (groupIdx < SETUP_GROUPS.length - 1)   { setGroupIdx(groupIdx + 1); setExIdx(0); }
    else                                             { setStep("done"); }
  };

  const skipEx = () => {
    // keep seed value, just advance
    if (exIdx < currentGroup.exercises.length - 1) { setExIdx(exIdx + 1); }
    else if (groupIdx < SETUP_GROUPS.length - 1)   { setGroupIdx(groupIdx + 1); setExIdx(0); }
    else                                             { setStep("done"); }
  };

  if (step === "welcome") return (
    <div style={{ background:C.bg, minHeight:"100vh", color:C.text, fontFamily:"'Inter',system-ui,sans-serif", maxWidth:480, margin:"0 auto", padding:"60px 24px 0" }}>
      <div style={{ fontSize:11, fontWeight:700, color:C.accent, letterSpacing:"0.15em", textTransform:"uppercase", marginBottom:8 }}>Welcome, Swan</div>
      <h1 style={{ fontSize:32, fontWeight:900, letterSpacing:"-0.03em", marginBottom:6, lineHeight:1.1 }}>Let's set you up properly</h1>
      <p style={{ fontSize:14, color:C.textDim, lineHeight:1.6, marginBottom:24 }}>
        Before your first session, we need your 1-rep max for each exercise so the app can prescribe your exact weights. We'll do this over your first 4 sessions — one group of exercises per day.
      </p>

      <div style={{ background:C.surface, borderRadius:14, padding:"16px 16px", marginBottom:16, border:`1px solid ${C.border}` }}>
        <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>Your stats loaded</div>
        {[
          ["Age",          "21"],
          ["Bodyweight",   "80 kg"],
          ["Body fat",     "18.3% (14.9 kg)"],
          ["Lean mass",    "65.1 kg"],
          ["BMR",          "1,979 kcal"],
          ["Est. TDEE",    "~2,700 kcal"],
          ["Phase angle",  "6.9° — good cell integrity"],
          ["Training",     "2-3 months — rapid adaptation phase"],
          ["Goal",         "Recomp — lose fat, build muscle"],
          ["Knee",         "Left — no loaded leg work"],
        ].map(([l,v]) => (
          <div key={l} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:`1px solid ${C.border}` }}>
            <span style={{ fontSize:13, color:C.textDim }}>{l}</span>
            <span style={{ fontSize:13, fontWeight:700 }}>{v}</span>
          </div>
        ))}
      </div>

      <div style={{ background:`${C.accent}12`, border:`1px solid ${C.accent}40`, borderRadius:12, padding:"12px 14px", marginBottom:24 }}>
        <div style={{ fontSize:12, fontWeight:800, color:C.accent, marginBottom:4 }}>Early adapter mode — 8 weeks</div>
        <div style={{ fontSize:12, color:C.textDim, lineHeight:1.5 }}>
          At 2-3 months in you're still in rapid neurological adaptation. The app will progress you after just 1 session of 2+ reps in the tank, rather than the standard 2. Expect frequent weight increases early on — that's correct.
        </div>
      </div>

      <button onClick={() => setStep("groups")}
        style={{ width:"100%", background:C.accent, color:"#000", border:"none", borderRadius:14, padding:"16px 0", fontWeight:900, fontSize:18, cursor:"pointer", letterSpacing:"-0.02em" }}>
        Start setup →
      </button>
      <button onClick={onComplete}
        style={{ width:"100%", background:"none", border:"none", color:C.muted, fontSize:13, cursor:"pointer", marginTop:12, textDecoration:"underline" }}>
        Skip setup (use estimated weights)
      </button>
    </div>
  );

  if (step === "groups") {
    const proto = EXERCISE_PROTOCOL[currentEx] || {};
    const targetReps = proto.ladder ? (currentEx.includes("Lateral")||currentEx.includes("Face Pull")||currentEx.includes("Rear Delt")||currentEx.includes("Fly")||currentEx.includes("Straight-Arm") ? "10-12" : currentEx.includes("Pushdown")||currentEx.includes("Extension")||currentEx.includes("Curl"&&!currentEx.includes("Barbell")) ? "8" : "5") : "5";
    const decisionRule = targetReps === "5"
      ? "Stop when you get exactly 5 clean reps and couldn't do a 6th without form breaking. That's your number."
      : `Stop when you get ${targetReps} clean reps and feel you had at most 1 left. Log it.`;

    return (
    <div style={{ background:C.bg, minHeight:"100vh", color:C.text, fontFamily:"'Inter',system-ui,sans-serif", maxWidth:480, margin:"0 auto", padding:"52px 20px 24px", overflowY:"auto" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}>
        <span style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em" }}>Setup {groupIdx+1}/4</span>
        <span style={{ fontSize:12, color:C.textDim }}>{doneEx}/{totalEx} confirmed</span>
      </div>
      <div style={{ height:4, background:C.surfaceHigh, borderRadius:4, marginBottom:18, overflow:"hidden" }}>
        <div style={{ height:"100%", background:C.accent, width:`${(doneEx/totalEx)*100}%`, transition:"width 0.3s" }} />
      </div>

      <div style={{ fontSize:11, fontWeight:700, color:C.accent, textTransform:"uppercase", letterSpacing:"0.12em", marginBottom:4 }}>{currentGroup.session}</div>
      <h2 style={{ fontSize:22, fontWeight:900, letterSpacing:"-0.02em", marginBottom:2 }}>{currentEx}</h2>
      <p style={{ fontSize:12, color:C.textDim, marginBottom:14 }}>{LIB[currentEx]?.muscle}</p>

      {/* Form tip */}
      {proto.tip && (
        <div style={{ background:`${C.blue}12`, border:`1px solid ${C.blue}40`, borderRadius:12, padding:"11px 14px", marginBottom:12 }}>
          <div style={{ fontSize:10, fontWeight:800, color:C.blue, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:4 }}>Form cue</div>
          <p style={{ fontSize:13, color:C.textDim, lineHeight:1.6, margin:0 }}>{proto.tip}</p>
        </div>
      )}

      {/* Ramping ladder */}
      {proto.ladder && (
        <div style={{ background:C.surface, borderRadius:12, padding:"12px 14px", marginBottom:12, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:10, fontWeight:800, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>
            Ramp up — rest 2 min between each ({proto.unit})
          </div>
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            {proto.ladder.map((w, i) => (
              <div key={i} style={{ flex:"1 0 28%", background:C.surfaceHigh, borderRadius:8, padding:"8px 6px", textAlign:"center", border:`1px solid ${C.border}` }}>
                <div style={{ fontSize:15, fontWeight:900, color: i === proto.ladder.length-1 ? C.accent : C.text }}>{w}</div>
                <div style={{ fontSize:10, color:C.muted }}>{i < proto.ladder.length-1 ? "×5 easy" : `×${targetReps} TEST`}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop:10, background:`${C.accent}10`, borderRadius:8, padding:"8px 10px" }}>
            <p style={{ fontSize:12, color:C.accent, fontWeight:700, margin:0 }}>Decision rule: {decisionRule}</p>
          </div>
          <p style={{ fontSize:11, color:C.muted, marginTop:8, marginBottom:0, lineHeight:1.5 }}>
            If the last ladder weight felt too easy, add 5-10kg and test that. If it was too hard, drop back one step and use that instead.
          </p>
        </div>
      )}

      {/* Log result */}
      <div style={{ background:C.surface, borderRadius:14, padding:"14px", marginBottom:12, border:`1px solid ${C.border}` }}>
        <div style={{ fontSize:11, fontWeight:800, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>Log your test set</div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Weight ({proto.unit||"kg"})</label>
            <input inputMode="decimal" value={testW} onChange={e=>setTestW(e.target.value)} placeholder={proto.start||"—"}
              style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"12px 0", textAlign:"center", fontWeight:900, fontSize:22, color:C.text, outline:"none", boxSizing:"border-box" }} />
          </div>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Reps achieved</label>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:3 }}>
              {["3","4","5","6","8","10","12","15"].map(v => (
                <button key={v} onClick={()=>setTestR(v)}
                  style={{ padding:"9px 0", borderRadius:6, border:`1px solid ${testR===v?C.accent:C.border}`, background:testR===v?`${C.accent}20`:"transparent", color:testR===v?C.accent:C.muted, fontWeight:800, fontSize:13, cursor:"pointer" }}>
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

        {est && (
          <div style={{ background:`${C.accent}12`, border:`1px solid ${C.accent}50`, borderRadius:10, padding:"10px 14px", textAlign:"center", marginBottom:10 }}>
            <div style={{ fontSize:11, color:C.textDim }}>Estimated 1RM</div>
            <div style={{ fontSize:30, fontWeight:900, color:C.accent }}>{est} kg</div>
          </div>
        )}

        <button onClick={saveAndNext} disabled={!est}
          style={{ width:"100%", background:est?C.accent:"#222", color:est?"#000":C.muted, border:"none", borderRadius:10, padding:"13px 0", fontWeight:900, fontSize:15, cursor:est?"pointer":"default", marginBottom:8 }}>
          Confirm & next →
        </button>
        <button onClick={skipEx}
          style={{ width:"100%", background:"none", border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 0", color:C.muted, fontWeight:700, fontSize:13, cursor:"pointer" }}>
          Skip — use estimated weight for now
        </button>
      </div>

      {/* exercise dots */}
      <div style={{ display:"flex", gap:6 }}>
        {currentGroup.exercises.map((name, i) => (
          <div key={name} style={{ flex:1, height:4, borderRadius:4, background: confirmed[name] ? C.accent : i===exIdx ? C.orange : C.surfaceHigh }} />
        ))}
      </div>
    </div>
  );}

  if (step === "done") return (
    <div style={{ background:C.bg, minHeight:"100vh", color:C.text, fontFamily:"'Inter',system-ui,sans-serif", maxWidth:480, margin:"0 auto", padding:"80px 24px 0", textAlign:"center" }}>
      <div style={{ fontSize:48, marginBottom:16 }}>🏆</div>
      <h1 style={{ fontSize:32, fontWeight:900, letterSpacing:"-0.03em", marginBottom:8 }}>You're set up</h1>
      <p style={{ fontSize:14, color:C.textDim, lineHeight:1.6, marginBottom:32 }}>
        Every exercise now has a 1RM. The app will prescribe your exact weights, auto-progress when you're ready, and track everything from here.
      </p>
      <button onClick={onComplete}
        style={{ width:"100%", background:C.accent, color:"#000", border:"none", borderRadius:14, padding:"16px 0", fontWeight:900, fontSize:18, cursor:"pointer" }}>
        Start training →
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// TODAY VIEW
// ─────────────────────────────────────────────────────────────
function TodayView({ db, rotationIdx, setRotationIdx, deloadDue, getFlag, onStart }) {
  const template = TEMPLATES[rotationIdx];
  const weekSessions = db.sessions.filter(s => Date.now() - new Date(s.completedAt||s.date).getTime() < 7*864e5).length;

  const buildSession = () => {
    const exercises = template.slots.map(slot => {
      const rm = db.oneRMs[slot.name]?.value || null;
      const flag = getFlag(slot.name);
      const base = rm ? working(rm, slot.pct) : null;
      const prescribed = (base && flag==="increase") ? base + 2.5 : base;
      const warmup = LIB[slot.name]?.compound && prescribed ? rampSets(prescribed) : [];
      return {
        name:slot.name, muscle:LIB[slot.name]?.muscle,
        compound:LIB[slot.name]?.compound, focus:slot.focus,
        repTarget:slot.repTarget, prescribedWeight:prescribed,
        increaseFlag:flag==="increase", warmupSets:warmup,
        workingSets:Array.from({length:slot.sets},()=>({ weight:prescribed?String(prescribed):"", reps:"", rir:"", done:false, note:"" })),
      };
    });
    const absExs = (template.abs||[]).map(a => ({
      name:a.name, muscle:"Core", compound:false, focus:"Core",
      repTarget:a.repTarget, prescribedWeight:null, warmupSets:[],
      workingSets:Array.from({length:a.sets},()=>({ weight:"", reps:"", rir:"", done:false, note:"" })),
    }));
    return { templateId:template.id, templateName:`${template.name} — ${template.subtitle}`, tag:template.tag, generalWarmup:template.generalWarmup, exercises:[...exercises,...absExs], date:new Date().toISOString() };
  };

  const flaggedEx = template.slots.filter(s => getFlag(s.name)==="increase").map(s=>s.name);
  const missingRM = template.slots.filter(s => db.oneRMs[s.name]?.seeded).map(s=>s.name);

  return (
    <div style={{ padding:"52px 18px 0" }}>
      {deloadDue && (
        <div style={{ background:"#7C3AED20", border:"1px solid #7C3AED", borderRadius:12, padding:"12px 16px", marginBottom:12 }}>
          <div style={{ fontWeight:800, fontSize:13, color:"#A78BFA" }}>⚠️ Deload week due</div>
          <div style={{ fontSize:12, color:C.textDim, marginTop:2 }}>18 sessions logged. Drop all weights 40% this week — CNS needs it.</div>
        </div>
      )}
      {db.earlyPhase && (
        <div style={{ background:`${C.blue}15`, border:`1px solid ${C.blue}50`, borderRadius:12, padding:"10px 14px", marginBottom:12 }}>
          <div style={{ fontSize:12, fontWeight:700, color:C.blue }}>⚡ Early adapter mode — session {db.sessionCount}/32</div>
          <div style={{ fontSize:11, color:C.textDim, marginTop:2 }}>Progressing after 1 session of 2+ reps in the tank.</div>
        </div>
      )}
      {flaggedEx.length > 0 && (
        <div style={{ background:`${C.accent}12`, border:`1px solid ${C.accent}`, borderRadius:12, padding:"12px 14px", marginBottom:12 }}>
          <div style={{ fontWeight:800, fontSize:13, color:C.accent, marginBottom:4 }}>⬆ Ready to increase</div>
          {flaggedEx.map(name=>(
            <div key={name} style={{ fontSize:12, color:C.textDim }}>+2.5kg on <span style={{ color:C.text, fontWeight:600 }}>{name}</span> today</div>
          ))}
        </div>
      )}
      {missingRM.length > 0 && (
        <div style={{ background:`${C.orange}12`, border:`1px solid ${C.orange}50`, borderRadius:12, padding:"10px 14px", marginBottom:12 }}>
          <div style={{ fontSize:12, fontWeight:700, color:C.orange }}>📝 Estimated weights in use</div>
          <div style={{ fontSize:11, color:C.textDim, marginTop:2 }}>Log your first real set for {missingRM.slice(0,2).join(", ")}{missingRM.length>2?` +${missingRM.length-2} more`:""} to get accurate prescriptions.</div>
        </div>
      )}

      <div style={{ display:"flex", justifyContent:"space-between", marginBottom:4 }}>
        <span style={{ fontSize:11, fontWeight:700, color:C.accent, letterSpacing:"0.15em", textTransform:"uppercase" }}>Up next</span>
        <span style={{ fontSize:12, color:C.textDim }}>🔥 {weekSessions}/4 this week</span>
      </div>
      <h1 style={{ fontSize:28, fontWeight:900, letterSpacing:"-0.03em", margin:"0 0 4px" }}>{template.name}</h1>
      <p style={{ fontSize:14, color:C.textDim, margin:"0 0 18px" }}>{template.subtitle}</p>

      <div style={{ display:"flex", gap:8, marginBottom:18 }}>
        {TEMPLATES.map((t,i)=>(
          <button key={t.id} onClick={()=>setRotationIdx(i)}
            style={{ flex:1, padding:"8px 0", borderRadius:10, border:`1px solid ${i===rotationIdx?C.accent:C.border}`, background:i===rotationIdx?C.accent:"transparent", color:i===rotationIdx?"#000":C.muted, fontWeight:800, fontSize:10, cursor:"pointer", lineHeight:1.4 }}>
            {t.name.split(" ")[0]}<br/>{t.name.split(" ")[1]}
          </button>
        ))}
      </div>

      <Section label="Warmup">
        {template.generalWarmup.map((step,i)=>(
          <div key={i} style={{ display:"flex", gap:10, alignItems:"flex-start", padding:"7px 0", borderBottom:`1px solid ${C.border}` }}>
            <span style={{ color:C.accent, fontWeight:800, fontSize:12, minWidth:16 }}>{i+1}</span>
            <span style={{ fontSize:13, color:C.textDim, lineHeight:1.5 }}>{step}</span>
          </div>
        ))}
      </Section>

      <Section label="Exercises">
        {template.slots.map((slot,i)=>{
          const rm = db.oneRMs[slot.name]?.value;
          const flag = getFlag(slot.name);
          const seeded = db.oneRMs[slot.name]?.seeded;
          const w = rm ? working(rm, slot.pct) + (flag==="increase"?2.5:0) : null;
          return (
            <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:`1px solid ${C.border}` }}>
              <div>
                <div style={{ fontWeight:700, fontSize:13, display:"flex", alignItems:"center", gap:6 }}>
                  {slot.name}
                  {flag==="increase" && <span style={{ fontSize:10, background:C.accent, color:"#000", padding:"1px 6px", borderRadius:20, fontWeight:800 }}>⬆ UP</span>}
                  {seeded && <span style={{ fontSize:10, background:`${C.orange}30`, color:C.orange, padding:"1px 6px", borderRadius:20, fontWeight:700 }}>est.</span>}
                </div>
                <div style={{ fontSize:11, color:C.textDim }}>{LIB[slot.name]?.muscle}</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontWeight:900, fontSize:16, color:seeded?C.orange:C.accent }}>{w?`${w} kg`:"—"}</div>
                <div style={{ fontSize:11, color:C.textDim }}>{slot.sets}×{slot.repTarget}</div>
              </div>
            </div>
          );
        })}
      </Section>

      <Section label="Ab Finisher">
        {template.abs.map((a,i)=>(
          <div key={i} style={{ fontSize:13, color:C.textDim, padding:"6px 0", borderBottom:`1px solid ${C.border}` }}>
            {a.name} — {a.sets}×{a.repTarget}
          </div>
        ))}
      </Section>

      <button onClick={()=>onStart(buildSession())}
        style={{ width:"100%", background:C.accent, color:"#000", fontWeight:900, fontSize:18, border:"none", borderRadius:14, padding:"16px 0", cursor:"pointer", marginTop:4, marginBottom:8, letterSpacing:"-0.02em" }}>
        Start workout →
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// SESSION VIEW
// ─────────────────────────────────────────────────────────────
function SessionView({ session, setSession, onFinish, onCancel }) {
  const [phase, setPhase]         = useState("warmup");
  const [warmupStep, setWarmupStep] = useState(0);
  const [exIdx, setExIdx]         = useState(0);
  const [restTimer, setRestTimer] = useState(null);
  const [restRunning, setRestRunning] = useState(false);
  const timerRef = useRef(null);

  const mainExs = session.exercises.filter(e=>e.focus!=="Core");
  const absExs  = session.exercises.filter(e=>e.focus==="Core");
  const activeExs = phase==="abs" ? absExs : mainExs;
  const curEx = activeExs[exIdx];

  const startRest = (secs) => {
    clearInterval(timerRef.current);
    setRestTimer(secs); setRestRunning(true);
    timerRef.current = setInterval(()=>{
      setRestTimer(prev=>{ if(prev<=1){clearInterval(timerRef.current);setRestRunning(false);return 0;} return prev-1; });
    },1000);
  };
  useEffect(()=>()=>clearInterval(timerRef.current),[]);

  const updateSession = (updated) => setSession({ ...session, exercises: session.exercises.map(ex => updated.find(u=>u.name===ex.name)||ex) });

  const updateSet = (eIdx, sIdx, field, value) => {
    const updated = [...(phase==="abs"?[...mainExs,...absExs]:session.exercises)];
    const globalIdx = session.exercises.findIndex(e=>e.name===activeExs[eIdx].name);
    updated[globalIdx] = { ...updated[globalIdx], workingSets: updated[globalIdx].workingSets.map((s,j)=>j===sIdx?{...s,[field]:value}:s) };
    setSession({ ...session, exercises: updated });
  };

  const toggleDone = (eIdx, sIdx) => {
    const globalIdx = session.exercises.findIndex(e=>e.name===activeExs[eIdx].name);
    const ex = session.exercises[globalIdx];
    const nowDone = !ex.workingSets[sIdx].done;
    const updated = session.exercises.map((e,i)=>i!==globalIdx?e:{ ...e, workingSets:e.workingSets.map((s,j)=>j===sIdx?{...s,done:nowDone}:s) });
    setSession({ ...session, exercises: updated });
    if (nowDone) startRest(ex.compound?150:75);
  };

  const totalSets = session.exercises.reduce((s,e)=>s+e.workingSets.length,0);
  const doneSets  = session.exercises.reduce((s,e)=>s+e.workingSets.filter(x=>x.done).length,0);
  const pct = totalSets ? Math.round((doneSets/totalSets)*100) : 0;

  return (
    <div style={{ padding:"16px 18px 0", minHeight:"100vh" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
        <button onClick={onCancel} style={{ background:"none", border:"none", color:C.muted, fontSize:22, cursor:"pointer" }}>✕</button>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontWeight:900, fontSize:14 }}>{session.templateName}</div>
          <div style={{ fontSize:11, color:C.textDim }}>{doneSets}/{totalSets} sets done</div>
        </div>
        <div style={{ fontSize:14, fontWeight:900, color:C.accent }}>{pct}%</div>
      </div>

      <div style={{ height:4, background:C.surfaceHigh, borderRadius:4, marginBottom:14, overflow:"hidden" }}>
        <div style={{ height:"100%", background:C.accent, width:`${pct}%`, transition:"width 0.3s" }} />
      </div>

      {restRunning && (
        <div style={{ background:C.surfaceHigh, borderRadius:12, padding:"10px 16px", marginBottom:10, display:"flex", justifyContent:"space-between", alignItems:"center", border:`1px solid ${C.accent}40` }}>
          <span style={{ fontSize:13, color:C.textDim }}>Rest</span>
          <span style={{ fontSize:24, fontWeight:900, color:C.accent, fontVariantNumeric:"tabular-nums" }}>{Math.floor(restTimer/60)}:{String(restTimer%60).padStart(2,"0")}</span>
          <button onClick={()=>{clearInterval(timerRef.current);setRestRunning(false);}} style={{ background:"none", border:"none", color:C.muted, cursor:"pointer", fontSize:12 }}>Skip</button>
        </div>
      )}

      <div style={{ display:"flex", gap:8, marginBottom:14 }}>
        {["warmup","lift","abs"].map(p=>(
          <button key={p} onClick={()=>{setPhase(p);setExIdx(0);}}
            style={{ flex:1, padding:"7px 0", borderRadius:8, border:`1px solid ${phase===p?C.accent:C.border}`, background:phase===p?C.accent:"transparent", color:phase===p?"#000":C.muted, fontWeight:800, fontSize:11, textTransform:"uppercase", cursor:"pointer" }}>
            {p==="lift"?"Lift":p==="warmup"?"Warmup":"Abs"}
          </button>
        ))}
      </div>

      {phase==="warmup" && (
        <div>
          <p style={{ fontSize:13, color:C.textDim, marginBottom:10 }}>Tick each step off before loading any bar.</p>
          {session.generalWarmup.map((step,i)=>(
            <div key={i} onClick={()=>setWarmupStep(i===warmupStep?-1:i)}
              style={{ background:warmupStep>=i?`${C.accent}12`:C.surface, border:`1px solid ${warmupStep>=i?C.accent:C.border}`, borderRadius:12, padding:"12px 14px", marginBottom:8, cursor:"pointer", display:"flex", gap:12, alignItems:"center" }}>
              <span style={{ width:24, height:24, borderRadius:"50%", background:warmupStep>=i?C.accent:C.surfaceHigh, color:warmupStep>=i?"#000":C.muted, display:"flex", alignItems:"center", justifyContent:"center", fontWeight:900, fontSize:12, flexShrink:0 }}>
                {warmupStep>=i?"✓":i+1}
              </span>
              <span style={{ fontSize:13, color:warmupStep>=i?C.text:C.textDim, lineHeight:1.5 }}>{step}</span>
            </div>
          ))}
          <button onClick={()=>setPhase("lift")} style={{ width:"100%", marginTop:6, background:C.accent, color:"#000", border:"none", borderRadius:12, padding:"14px 0", fontWeight:900, fontSize:16, cursor:"pointer" }}>
            Warmup done → Start lifting
          </button>
        </div>
      )}

      {(phase==="lift"||phase==="abs") && curEx && (
        <div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
            <button onClick={()=>setExIdx(Math.max(0,exIdx-1))} disabled={exIdx===0}
              style={{ background:"none", border:"none", color:exIdx===0?C.border:C.textDim, fontSize:26, cursor:"pointer" }}>‹</button>
            <div style={{ textAlign:"center" }}>
              <div style={{ fontWeight:900, fontSize:16 }}>{curEx.name}</div>
              <div style={{ fontSize:11, color:C.textDim }}>{curEx.muscle} · {exIdx+1}/{activeExs.length}</div>
            </div>
            <button onClick={()=>setExIdx(Math.min(activeExs.length-1,exIdx+1))} disabled={exIdx===activeExs.length-1}
              style={{ background:"none", border:"none", color:exIdx===activeExs.length-1?C.border:C.textDim, fontSize:26, cursor:"pointer" }}>›</button>
          </div>

          <div style={{ background:C.surface, borderRadius:12, padding:"12px 14px", marginBottom:10, display:"flex", justifyContent:"space-between", border:`1px solid ${C.border}` }}>
            <div><div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em" }}>Target</div><div style={{ fontWeight:900, fontSize:18 }}>{curEx.repTarget} reps</div></div>
            {curEx.prescribedWeight&&<div style={{ textAlign:"center" }}><div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em" }}>Load</div><div style={{ fontWeight:900, fontSize:18, color:C.accent }}>{curEx.prescribedWeight} kg</div></div>}
            <div style={{ textAlign:"right" }}><div style={{ fontSize:10, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em" }}>Rest</div><div style={{ fontWeight:900, fontSize:18 }}>{curEx.compound?"2:30":"1:15"}</div></div>
          </div>

          {curEx.warmupSets?.length>0&&(
            <div style={{ background:C.surface, borderRadius:12, padding:"10px 14px", marginBottom:10, border:`1px solid ${C.border}` }}>
              <div style={{ fontSize:10, fontWeight:800, color:C.textDim, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8 }}>Ramp-up sets (do these first)</div>
              {curEx.warmupSets.map((ws,i)=>(
                <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:i<curEx.warmupSets.length-1?`1px solid ${C.border}`:"none" }}>
                  <span style={{ fontSize:13, fontWeight:700 }}>{ws.weight} kg × {ws.reps}</span>
                  <span style={{ fontSize:11, color:C.muted, fontStyle:"italic" }}>{ws.note}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ background:C.surface, borderRadius:12, overflow:"hidden", border:`1px solid ${C.border}`, marginBottom:10 }}>
            <div style={{ display:"grid", gridTemplateColumns:"24px 1fr 1fr 1fr 36px", gap:4, padding:"8px 10px", background:C.surfaceHigh }}>
              {["#","kg","Reps","In tank",""].map((h,i)=>(
                <span key={i} style={{ fontSize:10, fontWeight:700, color:C.muted, textTransform:"uppercase", textAlign:"center" }}>{h}</span>
              ))}
            </div>
            {curEx.workingSets.map((set,sIdx)=>(
              <div key={sIdx} style={{ display:"grid", gridTemplateColumns:"24px 1fr 1fr 1fr 36px", gap:4, padding:"8px 10px", borderTop:`1px solid ${C.border}`, background:set.done?`${C.green}08`:"transparent", alignItems:"center" }}>
                <span style={{ fontSize:12, fontWeight:700, color:set.done?C.green:C.muted, textAlign:"center" }}>{sIdx+1}</span>
                <input inputMode="decimal" value={set.weight} onChange={e=>updateSet(exIdx,sIdx,"weight",e.target.value)}
                  style={{ background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 2px", textAlign:"center", fontWeight:800, fontSize:14, color:C.text, outline:"none", width:"100%" }} />
                <input inputMode="numeric" value={set.reps} onChange={e=>updateSet(exIdx,sIdx,"reps",e.target.value)}
                  style={{ background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:7, padding:"7px 2px", textAlign:"center", fontWeight:800, fontSize:14, color:C.text, outline:"none", width:"100%" }} />
                <div style={{ display:"flex", gap:2 }}>
                  {["0","1","2","3+"].map(v=>(
                    <button key={v} onClick={()=>updateSet(exIdx,sIdx,"rir",v)}
                      style={{ flex:1, padding:"6px 0", borderRadius:5, border:`1px solid ${set.rir===v?C.accent:C.border}`, background:set.rir===v?`${C.accent}25`:"transparent", color:set.rir===v?C.accent:C.muted, fontWeight:800, fontSize:10, cursor:"pointer" }}>
                      {v}
                    </button>
                  ))}
                </div>
                <button onClick={()=>toggleDone(exIdx,sIdx)}
                  style={{ width:34, height:34, borderRadius:7, border:`1px solid ${set.done?C.green:C.border}`, background:set.done?`${C.green}25`:"transparent", cursor:"pointer", fontSize:15 }}>
                  {set.done?"✓":"○"}
                </button>
              </div>
            ))}
          </div>

          <textarea placeholder="Notes for this exercise…" rows={2} value={curEx.note||""}
            onChange={e=>setSession({...session,exercises:session.exercises.map(ex=>ex.name===curEx.name?{...ex,note:e.target.value}:ex)})}
            style={{ width:"100%", background:C.surface, border:`1px solid ${C.border}`, borderRadius:10, padding:"10px 12px", color:C.textDim, fontSize:13, resize:"none", outline:"none", boxSizing:"border-box" }} />
        </div>
      )}

      {pct===100&&(
        <button onClick={()=>onFinish(session)}
          style={{ width:"100%", background:C.green, color:"#000", border:"none", borderRadius:14, padding:"16px 0", fontWeight:900, fontSize:18, cursor:"pointer", marginTop:10 }}>
          Save session ✓
        </button>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PROGRESS VIEW
// ─────────────────────────────────────────────────────────────
function ProgressView({ db }) {
  const sessions = [...db.sessions].reverse();
  const totalVol  = db.sessions.reduce((s,x)=>s+(x.totalVolume||0),0);
  const volSeries = db.sessions.slice(-10).map(s=>s.totalVolume||0);
  const maxVol    = Math.max(...volSeries,1);
  const exHistory = {};
  db.sessions.forEach(s=>{
    s.exercises?.forEach(ex=>{
      if(!exHistory[ex.name]) exHistory[ex.name]=[];
      const maxW=Math.max(...(ex.workingSets||[]).filter(s=>s.done).map(s=>parseFloat(s.weight)||0));
      if(maxW>0) exHistory[ex.name].push({ date:s.completedAt, weight:maxW });
    });
  });

  return (
    <div style={{ padding:"52px 18px 0" }}>
      <h1 style={{ fontSize:28, fontWeight:900, letterSpacing:"-0.03em", marginBottom:18 }}>Progress</h1>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:18 }}>
        <StatTile label="Sessions" value={db.sessions.length} color={C.accent} />
        <StatTile label="Volume" value={`${(totalVol/1000).toFixed(1)}t`} color={C.blue} />
        <StatTile label="Phase" value={db.earlyPhase?"Early":"Base"} color={C.orange} />
      </div>

      {volSeries.length>1&&(
        <div style={{ background:C.surface, borderRadius:14, padding:"14px", marginBottom:16, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>Volume — last {volSeries.length} sessions</div>
          <div style={{ display:"flex", alignItems:"flex-end", gap:4, height:72 }}>
            {volSeries.map((v,i)=>(
              <div key={i} style={{ flex:1, background:`linear-gradient(to top,${C.accent},${C.accent}70)`, borderRadius:"3px 3px 0 0", height:`${Math.max(4,(v/maxVol)*100)}%` }} />
            ))}
          </div>
        </div>
      )}

      {Object.entries(exHistory).slice(0,6).map(([name,hist])=>{
        const ws=hist.map(h=>h.weight); const mW=Math.max(...ws,1);
        const delta = ws.length>1 ? ws[ws.length-1]-ws[0] : 0;
        return (
          <div key={name} style={{ background:C.surface, borderRadius:14, padding:"12px 14px", marginBottom:8, border:`1px solid ${C.border}` }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}>
              <span style={{ fontWeight:800, fontSize:13 }}>{name}</span>
              <div style={{ textAlign:"right" }}>
                <span style={{ fontWeight:900, color:C.accent, fontSize:14 }}>{ws[ws.length-1]}kg</span>
                {delta!==0&&<span style={{ fontSize:11, color:delta>0?C.green:C.red, marginLeft:6 }}>{delta>0?"+":""}{delta.toFixed(1)}kg</span>}
              </div>
            </div>
            <div style={{ display:"flex", alignItems:"flex-end", gap:3, height:28 }}>
              {ws.map((w,i)=>(
                <div key={i} style={{ flex:1, background:i===ws.length-1?C.accent:C.surfaceHigh, borderRadius:"2px 2px 0 0", height:`${Math.max(6,(w/mW)*100)}%` }} />
              ))}
            </div>
          </div>
        );
      })}

      <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", margin:"12px 0 8px" }}>History</div>
      {sessions.length===0?(
        <div style={{ background:C.surface, borderRadius:12, padding:28, textAlign:"center", color:C.muted, border:`1px solid ${C.border}`, fontSize:13 }}>
          No sessions yet. Start your first workout.
        </div>
      ):sessions.map((s,i)=>(
        <div key={i} style={{ background:C.surface, borderRadius:12, padding:"12px 14px", marginBottom:8, display:"flex", justifyContent:"space-between", alignItems:"center", border:`1px solid ${C.border}` }}>
          <div>
            <div style={{ fontWeight:700, fontSize:13 }}>{s.templateName}</div>
            <div style={{ fontSize:11, color:C.textDim }}>{new Date(s.completedAt||s.date).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontWeight:900, color:C.accent, fontSize:14 }}>{Math.round(s.totalVolume||0).toLocaleString()}kg</div>
            <div style={{ fontSize:10, color:C.textDim }}>volume</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// 1RM VIEW
// ─────────────────────────────────────────────────────────────
function MaxesView({ db, setDB, showToast }) {
  const [selEx, setSelEx] = useState(Object.keys(LIB)[0]);
  const [w, setW]         = useState("");
  const [r, setR]         = useState("5");
  const est = w&&r ? epley(parseFloat(w),parseInt(r)) : null;
  const pctRows = [
    {pct:90,label:"1-3 reps · Max strength"},{pct:80,label:"4-6 reps · Strength"},
    {pct:75,label:"6-8 reps · Strength/size"},{pct:70,label:"8-10 reps · Hypertrophy"},
    {pct:65,label:"10-12 reps · Hypertrophy"},{pct:60,label:"12-15 reps · Volume"},
  ];
  const save1RM = () => {
    if(!est) return;
    setDB(prev=>({...prev,oneRMs:{...prev.oneRMs,[selEx]:{value:est,date:new Date().toISOString(),seeded:false}}}));
    setW("");setR("5");
    showToast(`1RM saved — ${selEx}`);
  };
  const all = Object.entries(db.oneRMs).sort((a,b)=>a[0].localeCompare(b[0]));

  return (
    <div style={{ padding:"52px 18px 0" }}>
      <h1 style={{ fontSize:28, fontWeight:900, letterSpacing:"-0.03em", marginBottom:6 }}>1RM Tracker</h1>
      <p style={{ fontSize:13, color:C.textDim, marginBottom:18 }}>Log any best set. The app prescribes your working weights from this.</p>

      <div style={{ background:C.surface, borderRadius:14, padding:"14px", marginBottom:14, border:`1px solid ${C.border}` }}>
        <label style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", display:"block", marginBottom:8 }}>Exercise</label>
        <select value={selEx} onChange={e=>setSelEx(e.target.value)}
          style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 12px", color:C.text, fontSize:14, outline:"none", marginBottom:12 }}>
          {Object.keys(LIB).map(n=><option key={n} value={n}>{n}</option>)}
        </select>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Weight (kg)</label>
            <input inputMode="decimal" value={w} onChange={e=>setW(e.target.value)} placeholder="e.g. 80"
              style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"11px 0", textAlign:"center", fontWeight:900, fontSize:20, color:C.text, outline:"none", boxSizing:"border-box" }} />
          </div>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Reps</label>
            <input inputMode="numeric" value={r} onChange={e=>setR(e.target.value)} placeholder="5"
              style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"11px 0", textAlign:"center", fontWeight:900, fontSize:20, color:C.text, outline:"none", boxSizing:"border-box" }} />
          </div>
        </div>
        {est&&(
          <>
            <div style={{ background:`${C.accent}12`, border:`1px solid ${C.accent}50`, borderRadius:10, padding:"10px 14px", textAlign:"center", marginBottom:10 }}>
              <div style={{ fontSize:11, color:C.textDim }}>Estimated 1RM</div>
              <div style={{ fontSize:30, fontWeight:900, color:C.accent }}>{est} kg</div>
            </div>
            <div style={{ marginBottom:10 }}>
              {pctRows.map(row=>(
                <div key={row.pct} style={{ display:"flex", justifyContent:"space-between", padding:"5px 0", borderBottom:`1px solid ${C.border}` }}>
                  <span style={{ fontSize:12, color:C.textDim }}>{row.label}</span>
                  <span style={{ fontWeight:800, fontSize:13 }}>{working(est,row.pct)} kg <span style={{ fontSize:10, color:C.muted }}>({row.pct}%)</span></span>
                </div>
              ))}
            </div>
            <button onClick={save1RM} style={{ width:"100%", background:C.accent, color:"#000", border:"none", borderRadius:10, padding:"12px 0", fontWeight:900, fontSize:15, cursor:"pointer" }}>
              Save as 1RM
            </button>
          </>
        )}
      </div>

      <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8 }}>All 1RMs</div>
      {all.map(([name,m])=>(
        <div key={name} style={{ background:C.surface, borderRadius:12, padding:"11px 14px", marginBottom:7, display:"flex", justifyContent:"space-between", alignItems:"center", border:`1px solid ${m.seeded?C.border:C.border}` }}>
          <div>
            <div style={{ fontWeight:700, fontSize:13 }}>{name}</div>
            <div style={{ fontSize:11, color:C.textDim }}>{m.seeded?"Estimated":"Confirmed"} · {new Date(m.date).toLocaleDateString("en-GB",{day:"numeric",month:"short"})}</div>
          </div>
          <div style={{ textAlign:"right" }}>
            <div style={{ fontWeight:900, fontSize:18, color:m.seeded?C.orange:C.accent }}>{m.value} kg</div>
            {m.seeded&&<div style={{ fontSize:10, color:C.orange }}>update in session</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// BODY VIEW
// ─────────────────────────────────────────────────────────────
function BodyView({ db, setDB, showToast }) {
  const [bw, setBw] = useState("");
  const [bf, setBf] = useState("");
  const logBody = () => {
    if(!bw) return;
    setDB(prev=>({...prev,bodyLog:[...prev.bodyLog,{date:new Date().toISOString(),weight:parseFloat(bw),bodyFat:parseFloat(bf)||null}]}));
    setBw("");setBf("");showToast("Logged ✓");
  };
  const log=[...db.bodyLog].reverse();
  const weights=db.bodyLog.map(e=>e.weight);
  const maxW=Math.max(...weights,1),minW=Math.min(...weights,0);
  const leanMass = db.bodyLog.length>0 ? (weights[weights.length-1]*(1-(db.bodyLog[db.bodyLog.length-1].bodyFat||USER.bodyFat)/100)).toFixed(1) : USER.leanMass;

  return (
    <div style={{ padding:"52px 18px 0" }}>
      <h1 style={{ fontSize:28, fontWeight:900, letterSpacing:"-0.03em", marginBottom:4 }}>Body</h1>
      <p style={{ fontSize:13, color:C.textDim, marginBottom:16 }}>Weigh in weekly — same day, same time, post-toilet, pre-food.</p>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:8, marginBottom:16 }}>
        <StatTile label="Weight" value={weights.length>0?`${weights[weights.length-1]}kg`:`${USER.weight}kg`} color={C.accent} />
        <StatTile label="Body fat" value={`${db.bodyLog[db.bodyLog.length-1]?.bodyFat||USER.bodyFat}%`} color={C.orange} />
        <StatTile label="Lean" value={`${leanMass}kg`} color={C.green} />
      </div>

      <div style={{ background:C.surface, borderRadius:14, padding:"14px", marginBottom:14, border:`1px solid ${C.border}` }}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:10 }}>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Bodyweight (kg)</label>
            <input inputMode="decimal" value={bw} onChange={e=>setBw(e.target.value)} placeholder="80.0"
              style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"11px 0", textAlign:"center", fontWeight:900, fontSize:20, color:C.text, outline:"none", boxSizing:"border-box" }} />
          </div>
          <div>
            <label style={{ fontSize:11, fontWeight:700, color:C.muted, display:"block", marginBottom:5 }}>Body fat % (optional)</label>
            <input inputMode="decimal" value={bf} onChange={e=>setBf(e.target.value)} placeholder="18.3"
              style={{ width:"100%", background:C.surfaceHigh, border:`1px solid ${C.border}`, borderRadius:8, padding:"11px 0", textAlign:"center", fontWeight:900, fontSize:20, color:C.text, outline:"none", boxSizing:"border-box" }} />
          </div>
        </div>
        <button onClick={logBody} style={{ width:"100%", background:C.accent, color:"#000", border:"none", borderRadius:10, padding:"12px 0", fontWeight:900, fontSize:15, cursor:"pointer" }}>
          Log today
        </button>
      </div>

      {weights.length>1&&(
        <div style={{ background:C.surface, borderRadius:14, padding:"14px", marginBottom:14, border:`1px solid ${C.border}` }}>
          <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:10 }}>Bodyweight trend</div>
          <div style={{ display:"flex", alignItems:"flex-end", gap:4, height:56 }}>
            {weights.map((w,i)=>{
              const pct=maxW===minW?50:((w-minW)/(maxW-minW))*100;
              return <div key={i} style={{ flex:1, background:i===weights.length-1?C.accent:C.blue, borderRadius:"3px 3px 0 0", height:`${Math.max(8,pct)}%`, opacity:0.85 }} />;
            })}
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", marginTop:4 }}>
            <span style={{ fontSize:11, color:C.textDim }}>Start: {weights[0]}kg</span>
            <span style={{ fontSize:11, color:C.accent, fontWeight:800 }}>Now: {weights[weights.length-1]}kg</span>
          </div>
        </div>
      )}

      <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8 }}>Log</div>
      {log.length===0?(
        <div style={{ background:C.surface, borderRadius:12, padding:24, textAlign:"center", color:C.muted, border:`1px solid ${C.border}`, fontSize:13 }}>
          Log your first weigh-in above.
        </div>
      ):log.map((e,i)=>(
        <div key={i} style={{ background:C.surface, borderRadius:12, padding:"11px 14px", marginBottom:7, display:"flex", justifyContent:"space-between", border:`1px solid ${C.border}` }}>
          <span style={{ fontSize:12, color:C.textDim }}>{new Date(e.date).toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"})}</span>
          <div style={{ textAlign:"right" }}>
            <span style={{ fontWeight:900, color:C.accent }}>{e.weight}kg</span>
            {e.bodyFat&&<span style={{ fontSize:11, color:C.textDim, marginLeft:8 }}>{e.bodyFat}% BF</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── SHARED ───────────────────────────────────────────────────
function Section({ label, children }) {
  return (
    <div style={{ marginBottom:18 }}>
      <div style={{ fontSize:11, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.1em", marginBottom:8 }}>{label}</div>
      <div style={{ background:C.surface, borderRadius:14, padding:"4px 14px", border:`1px solid ${C.border}` }}>{children}</div>
    </div>
  );
}
function StatTile({ label, value, color }) {
  return (
    <div style={{ background:C.surface, borderRadius:12, padding:"12px 10px", border:`1px solid ${C.border}` }}>
      <div style={{ fontSize:9, fontWeight:700, color:C.muted, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:20, fontWeight:900, color }}>{value}</div>
    </div>
  );
}

