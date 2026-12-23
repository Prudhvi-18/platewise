// Paste your Supabase values here (see README). Empty = demo mode, saved in this browser only.
const SUPABASE_URL = "https://rwyxrhvdgseeqeqdwjog.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_70j6cTZCiTG1N0FbfUG1mQ_d5x4K1R_"; // the public "anon / publishable" key, never the secret key

// Approximate values per 100 g: [kcal, protein, carbs, fat]
const FOODS = {"Rice, cooked":[130,2.7,28,.3],"Rice, raw":[360,7,79,.6],"Roti / chapati":[297,9,55,4],"Idli":[135,4,28,.4],"Dosa, plain":[168,4,29,4],"Toor dal, cooked":[120,7,20,.5],"Chana, boiled":[164,9,27,2.6],"Rajma, boiled":[127,9,23,.5],"Chicken breast, cooked":[165,31,0,3.6],"Egg, whole":[143,13,.7,9.5],"Egg white":[52,11,.7,.2],"Fish (rohu), raw":[97,17,0,2.5],"Paneer":[296,18,4,23],"Curd, whole milk":[61,3.5,4.7,3.3],"Milk, toned":[58,3.1,4.7,3],"Soya chunks, dry":[345,52,33,.5],"Tofu":[76,8,2,4.8],"Oats, dry":[389,17,66,7],"Banana":[89,1.1,23,.3],"Apple":[52,.3,14,.2],"Almonds":[579,21,22,50],"Peanuts":[567,26,16,49],"Ghee":[900,0,0,100],"Cooking oil":[884,0,0,100],"Potato, boiled":[87,1.9,20,.1],"Mixed vegetables":[65,2.6,13,.3]};

const sb = SUPABASE_URL ? supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const app = document.getElementById("app");
let user, profile, entries = [], weights = [], custom = [], tab = "today", range = 7, charts = [];
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString("en-CA"); };
let date = day();
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const sum = list => list.reduce((t, e) => ({ kcal: t.kcal + +e.kcal, p: t.p + +e.p, c: t.c + +e.c, f: t.f + +e.f }), { kcal: 0, p: 0, c: 0, f: 0 });
const r = n => Math.round(n);

// ---------- data ----------
const local = t => { try { return JSON.parse(localStorage.getItem("pw_" + t)) || []; } catch { return []; } };
const keep = (t, v) => localStorage.setItem("pw_" + t, JSON.stringify(v));
async function q(query) { const { data, error } = await query; if (error) { alert("Couldn’t reach your data: " + error.message); throw error; } return data; }
const list = async t => {
  if (!sb) return local(t);
  let all = [], from = 0, rows;
  do { rows = await q(sb.from(t).select("*").order(t === "profiles" ? "user_id" : "id").range(from, from + 999)); all.push(...rows); from += 1000; } while (rows.length === 1000);
  return all;
};
async function add(t, row) {
  if (sb) return (await q(sb.from(t).insert(row).select()))[0];
  row = { id: crypto.randomUUID(), ...row }; keep(t, [...local(t), row]); return row;
}
async function remove(t, id) { sb ? await q(sb.from(t).delete().eq("id", id)) : keep(t, local(t).filter(x => x.id !== id)); }

async function load() {
  const [p, e, w, f] = await Promise.all(["profiles", "entries", "weights", "foods"].map(list));
  profile = p[0]?.data; entries = e; weights = w.sort((a, b) => a.date.localeCompare(b.date)); custom = f;
  if (!profile) tab = "goals";
  render();
}

// ---------- sign in ----------
function login(sentTo) {
  app.innerHTML = `<h1>Platewise</h1><section><h2>${sentTo ? "Enter the code we emailed you" : "Sign up or log in"}</h2>${sentTo
    ? `<div class="row"><input id="code" inputmode="numeric" placeholder="Code"><button id="verify">Verify code</button></div>`
    : `<div class="row"><input id="name" placeholder="Name"><input id="email" type="email" placeholder="Email"></div><div class="row"><button id="send">Email me a code</button><button class="alt" id="google">Continue with Google</button></div>`}<small id="msg"></small></section>`;
  if (sentTo) $("verify").onclick = async () => {
    const { error } = await sb.auth.verifyOtp({ email: sentTo, token: $("code").value.trim(), type: "email" });
    if (error) $("msg").textContent = error.message;
  };
  else {
    $("send").onclick = async () => {
      const email = $("email").value.trim();
      const { error } = await sb.auth.signInWithOtp({ email, options: { data: { name: $("name").value.trim() } } });
      error ? $("msg").textContent = error.message : login(email);
    };
    $("google").onclick = () => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
  }
}

// ---------- goals ----------
function targets(v) {
  const bmr = 10 * v.weight + 6.25 * v.height - 5 * v.age + (v.sex === "male" ? 5 : -161);
  const tdee = bmr * v.activity;
  const [shift, perKg] = { lose: [-450, 1.6], recomp: [-300, 2], bulk: [300, 1.8], maintain: [0, 1.6] }[v.goal];
  const kcal = r(Math.max(tdee + shift, v.sex === "male" ? 1500 : 1200));
  const protein = r(perKg * Math.min(v.weight, 25 * (v.height / 100) ** 2));
  return { kcal, protein };
}

// ---------- screens ----------
const bar = (label, val, goal, color) => `<p>${label}: <b>${r(val)}</b> of ${goal} g</p><div class="bar"><i style="width:${Math.min(100, val / goal * 100)}%;background:var(${color})"></i></div>`;

function todayView() {
  const items = entries.filter(e => e.date === date), t = sum(items), g = profile;
  const fat = r(g.kcal * .25 / 9), carbs = r(Math.max(0, g.kcal - g.protein * 4 - fat * 9) / 4);
  const left = g.kcal - t.kcal, pl = g.protein - t.p;
  return `<section><input type="date" id="date" value="${date}" max="${day()}"><div class="big">${r(Math.abs(left))}</div><p>kcal ${left >= 0 ? "left" : "over"} (${r(t.kcal)} of ${g.kcal})</p>
  ${bar("Protein", t.p, g.protein, "--p")}${bar("Carbs", t.c, carbs, "--c")}${bar("Fat", t.f, fat, "--f")}
  <p><small>${pl > 5 ? `${r(pl)} g protein to go. Dal, curd, eggs, paneer, soya or chicken can help.` : "Protein target reached."}</small></p></section>
  <section><h2>Add food</h2><div class="row"><label>Food<select id="food">${[...Object.keys(FOODS), ...custom.map(f => f.name)].map(n => `<option>${esc(n)}</option>`).join("")}</select></label><label>Grams<input id="grams" type="number" min="1" value="100"></label></div><p id="preview"></p><button id="log">Add to log</button></section>
  <section><h2>Food log</h2>${items.map(e => `<div class="item"><span>${esc(e.name)}, ${e.grams} g<br><small>${r(e.kcal)} kcal, protein ${r(e.p)} g, carbs ${r(e.c)} g, fat ${r(e.f)} g</small></span><button class="alt" data-del="${e.id}" aria-label="Delete">×</button></div>`).join("") || "Nothing logged yet. Add your first food above."}</section>
  <section><h2>Add your own food</h2><small>Values per 100 g, from the packet label.</small><div class="row"><input id="fn" placeholder="Name"><input id="fk" type="number" placeholder="kcal"><input id="fp" type="number" placeholder="Protein g"><input id="fc" type="number" placeholder="Carbs g"><input id="ff" type="number" placeholder="Fat g"><button id="savefood">Save food</button></div></section>`;
}

function statsView() {
  const days = [...Array(range)].map((_, i) => day(range - 1 - i));
  const totals = days.map(d => sum(entries.filter(e => e.date === d)));
  const done = totals.filter((t, i) => t.kcal && days[i] !== day()), n = done.length;
  const avg = k => n ? r(done.reduce((s, t) => s + t[k], 0) / n) : 0;
  const onK = done.filter(t => Math.abs(t.kcal - profile.kcal) <= profile.kcal * .1).length;
  const onP = done.filter(t => t.p >= profile.protein * .9).length;
  let streak = 0; while (entries.some(e => e.date === day(streak + 1))) streak++;
  const note = !n ? "Log a full day to see your analysis." : avg("p") < profile.protein * .9 ? `Protein averages ${profile.protein - avg("p")} g below target. Add a protein food to each meal.` : avg("kcal") > profile.kcal * 1.1 ? "Calories are running above target. Check oil, ghee and snack portions." : avg("kcal") < profile.kcal * .85 ? "You’re eating well under target. Eat closer to it so you can keep it up and protect muscle." : "You’re close to your targets. Keep going.";
  setTimeout(() => {
    const line = (id, labels, a, b, color) => charts.push(new Chart($(id), { data: { labels, datasets: [{ type: "bar", label: a[0], data: a[1], backgroundColor: color }, ...(b ? [{ type: "line", label: b[0], data: b[1], borderColor: "#888", pointRadius: 0 }] : [])] } }));
    const short = days.map(d => d.slice(5));
    line("ck", short, ["Calories", totals.map(t => r(t.kcal))], ["Target", days.map(() => profile.kcal)], "#d99200");
    line("cp", short, ["Protein g", totals.map(t => r(t.p))], ["Target", days.map(() => profile.protein)], "#a3245c");
    charts.push(new Chart($("cw"), { type: "line", data: { labels: weights.map(w => w.date.slice(5)), datasets: [{ label: "Weight kg", data: weights.map(w => w.kg), borderColor: "#3d8b5f" }] } }));
  });
  return `<section><div class="row"><button class="${range === 7 ? "" : "alt"}" data-range="7">7 days</button><button class="${range === 30 ? "" : "alt"}" data-range="30">30 days</button></div>
  <h2>${note}</h2><p>Average ${avg("kcal")} kcal and ${avg("p")} g protein over ${n} logged days (today excluded).<br>Calories within 10% of target: ${onK} days. Protein at least 90%: ${onP} days. Streak before today: ${streak}.</p></section>
  <section><canvas id="ck"></canvas></section><section><canvas id="cp"></canvas></section>
  <section><h2>Weight</h2><div class="row"><input id="kg" type="number" step="0.1" placeholder="Today’s weight, kg"><button id="savekg">Save weight</button></div><canvas id="cw"></canvas></section>`;
}

function goalsView() {
  const v = profile || { age: "", sex: "female", height: "", weight: "", ideal: "", activity: 1.375, goal: "lose" };
  const num = (id, label) => `<label>${label}<input id="${id}" type="number" value="${v[id] ?? ""}"></label>`;
  const sel = (id, label, opts) => `<label>${label}<select id="${id}">${opts.map(([k, t]) => `<option value="${k}" ${String(v[id]) === String(k) ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  return `<section><h2>Your goal</h2><div class="row">${num("age", "Age")}${sel("sex", "Sex (for the formula)", [["female", "Female"], ["male", "Male"]])}${num("height", "Height, cm")}${num("weight", "Weight, kg")}${num("ideal", "Ideal weight, kg")}
  ${sel("activity", "Activity", [[1.2, "Mostly sitting"], [1.375, "Exercise 1–3 days"], [1.55, "Exercise 3–5 days"], [1.725, "Exercise 6–7 days"]])}
  ${sel("goal", "Goal", [["lose", "Lose weight"], ["recomp", "Lose fat, keep muscle"], ["bulk", "Gain muscle"], ["maintain", "Maintain"]])}
  ${num("kcal", "Own calorie target (optional)")}${num("protein", "Own protein target (optional)")}</div><button id="savegoal">Save goal</button>
  <p id="msg">${profile ? `Daily target: ${profile.kcal} kcal, ${profile.protein} g protein.` : ""}</p><small>Estimates for healthy adults. If you are pregnant, breastfeeding, or have diabetes, kidney disease or a history of eating disorders, ask a doctor or dietitian first.</small></section>`;
}

function render() {
  charts.forEach(c => c.destroy()); charts = [];
  if (!profile) tab = "goals";
  app.innerHTML = `<h1>Platewise</h1>${sb ? "" : "<small>Demo mode: data stays in this browser.</small>"}<nav>${[["today", "Today"], ["stats", "Progress"], ["goals", "Goal"]].map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${t}</button>`).join("")}${sb ? '<button id="out">Log out</button>' : ""}</nav>${{ today: todayView, stats: statsView, goals: goalsView }[tab]()}`;
  app.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  app.querySelectorAll("[data-range]").forEach(b => b.onclick = () => { range = +b.dataset.range; render(); });
  app.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => { await remove("entries", b.dataset.del); entries = entries.filter(e => e.id !== b.dataset.del); render(); });
  if ($("out")) $("out").onclick = () => sb.auth.signOut();
  if (tab === "today") bindToday();
  if ($("savekg")) $("savekg").onclick = async () => {
    const kg = +$("kg").value; if (!(kg > 20 && kg < 350)) return alert("Enter a weight in kg.");
    for (const w of weights.filter(w => w.date === day())) await remove("weights", w.id);
    weights = weights.filter(w => w.date !== day()); weights.push(await add("weights", { date: day(), kg })); render();
  };
  if ($("savegoal")) $("savegoal").onclick = saveGoal;
}

function bindToday() {
  const calc = () => {
    const name = $("food").value, g = Math.max(0, +$("grams").value), own = custom.find(f => f.name === name);
    const [k, p, c, f] = own ? [own.kcal, own.p, own.c, own.f] : FOODS[name];
    return { date, name, grams: g, kcal: k * g / 100, p: p * g / 100, c: c * g / 100, f: f * g / 100 };
  };
  const show = () => { const x = calc(); $("preview").textContent = `${r(x.kcal)} kcal, protein ${x.p.toFixed(1)} g, carbs ${x.c.toFixed(1)} g, fat ${x.f.toFixed(1)} g`; };
  $("food").onchange = $("grams").oninput = show; show();
  $("date").onchange = e => { date = e.target.value || day(); render(); };
  $("log").onclick = async () => { const x = calc(); if (!x.grams) return; $("log").disabled = true; entries.push(await add("entries", x)); render(); };
  $("savefood").onclick = async () => {
    const name = $("fn").value.trim(), [kcal, p, c, f] = ["fk", "fp", "fc", "ff"].map(i => +$(i).value);
    if (!name || FOODS[name] || custom.some(x => x.name === name)) return alert("Give the food a new name.");
    if ([kcal, p, c, f].some(n => n < 0) || kcal > 900 || p + c + f > 100) return alert("Check the values per 100 g.");
    custom.push(await add("foods", { name, kcal, p, c, f })); render();
  };
}

async function saveGoal() {
  const v = {};
  ["age", "height", "weight", "ideal", "activity", "kcal", "protein"].forEach(k => v[k] = +$(k).value);
  v.sex = $("sex").value; v.goal = $("goal").value;
  const fail = t => $("msg").textContent = t;
  if (v.age < 18 || v.age > 100) return fail("This calculator is for adults aged 18 to 100. If you’re under 18, please plan your diet with a doctor.");
  if (v.height < 120 || v.height > 230 || v.weight < 30 || v.weight > 300) return fail("Check your height and weight.");
  const low = 18.5 * (v.height / 100) ** 2;
  if (v.ideal < low) return fail(`That ideal weight is below the healthy range. Choose at least ${Math.ceil(low)} kg.`);
  if (["lose", "recomp"].includes(v.goal) && v.weight <= low) return fail("Your weight is already low for your height, so choose Maintain or Gain muscle.");
  const auto = targets(v), min = v.sex === "male" ? 1500 : 1200;
  // Keep a typed target only if the person changed it from the saved one
  const own = k => v[k] && v[k] !== profile?.[k] ? v[k] : auto[k];
  v.kcal = own("kcal"); v.protein = own("protein");
  if (v.kcal < min) return fail(`Set at least ${min} kcal. Lower intakes need medical supervision.`);
  if (sb) await q(sb.from("profiles").upsert({ user_id: user.id, data: v }));
  else keep("profiles", [{ data: v }]);
  profile = v; render();
}

if (!sb) load();
else sb.auth.onAuthStateChange((_, session) => {
  const next = session?.user;
  if (!next) { user = null; profile = null; entries = []; weights = []; custom = []; tab = "today"; login(); }
  else if (next.id !== user?.id) { user = next; setTimeout(load); }
});
