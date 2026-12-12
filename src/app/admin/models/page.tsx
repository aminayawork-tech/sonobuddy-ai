"use client";

import { useEffect, useMemo, useState } from "react";
import { COMPARE_MODELS, COMPARE_SAMPLES, type CompareSample } from "@/lib/modelCompare";

// Admin-only: runs the 10 test images through each model with the app's real scan prompt and shows the
// answers side by side, with cost and time per scan. The API route checks the admins table.

type Label = { id?: string; name: string; x: number; y: number; color?: string };
type Finding = { label: string; value: string; severity?: string };
type Analysis = {
  summary?: string;
  alertMessage?: string;
  alertLevel?: string;
  findings?: Finding[];
  labels?: Label[];
  imageQuality?: string;
};
type Result = {
  model: string;
  ms?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  analysis?: Analysis;
  error?: string;
  rawText?: string;
};
type Rating = "good" | "ok" | "wrong";

const ACCENT = "#7c3aed";
const RESULTS_KEY = "sbai_model_compare_results";
const RATINGS_KEY = "sbai_model_compare_ratings";
const key = (file: string, model: string) => `${file}|${model}`;

function load<T>(k: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(k) || "null") ?? fallback; } catch { return fallback; }
}
function save(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ }
}

async function toBase64(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function textOf(a?: Analysis) {
  if (!a) return "";
  return [a.summary, a.alertMessage, ...(a.findings ?? []).map((f) => `${f.label} ${f.value}`)].join(" ").toLowerCase();
}
function hit(sample: CompareSample, a?: Analysis) {
  const t = textOf(a);
  return sample.keywords.some((k) => t.includes(k.toLowerCase()));
}

function LabeledImage({ src, labels }: { src: string; labels?: Label[] }) {
  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-black">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="block w-full" />
      {(labels ?? []).map((l, i) => (
        <span key={i} className="absolute" style={{ left: `${l.x}%`, top: `${l.y}%`, transform: "translate(-50%, -50%)" }}>
          <span className="block h-2.5 w-2.5 rounded-full border-2 border-white mx-auto" style={{ background: l.color || "#a78bfa" }} />
          <span className="mt-0.5 block whitespace-nowrap rounded px-1 text-[10px] font-bold text-white" style={{ background: "rgba(0,0,0,0.7)" }}>{l.name}</span>
        </span>
      ))}
    </div>
  );
}

export default function ModelComparePage() {
  const [results, setResults] = useState<Record<string, Result>>({});
  const [ratings, setRatings] = useState<Record<string, Rating>>({});
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [enabled, setEnabled] = useState<string[]>(COMPARE_MODELS.map((m) => m.id));
  const [fatal, setFatal] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ total: number; done: number; failed: number; note?: string } | null>(null);

  useEffect(() => {
    setResults(load(RESULTS_KEY, {}));
    setRatings(load(RATINGS_KEY, {}));
  }, []);

  const runOne = async (sample: CompareSample, model: string) => {
    const k = key(sample.file, model);
    setRunning((s) => new Set(s).add(k));
    try {
      const imageBase64 = await toBase64(`/model-test/${sample.file}`);
      const res = await fetch("/api/admin/model-compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64, mediaType: "image/jpeg", protocolId: sample.protocolId, model }),
      });
      const text = await res.text();
      let data: Result;
      try {
        data = JSON.parse(text) as Result;
      } catch {
        data = { model, error: res.status === 504 ? "Timed out on the server (took too long)." : `Server error ${res.status}: ${text.slice(0, 120)}` };
      }
      if (res.status === 401 || res.status === 403) {
        setFatal(data.error ?? "Admins only.");
        return false;
      }
      setProgress((p) => p && { ...p, done: p.done + 1, failed: p.failed + (data.error ? 1 : 0) });
      setResults((r) => {
        const next = { ...r, [k]: data };
        save(RESULTS_KEY, next);
        return next;
      });
    } catch (err) {
      setProgress((p) => p && { ...p, done: p.done + 1, failed: p.failed + 1 });
      setResults((r) => ({ ...r, [k]: { model, error: `Could not reach the server: ${(err as Error).message}` } }));
    } finally {
      setRunning((s) => { const n = new Set(s); n.delete(k); return n; });
    }
    return true;
  };

  const runAll = async (onlyMissing: boolean) => {
    setFatal(null);
    const jobs = COMPARE_SAMPLES.flatMap((s) => enabled.map((m) => ({ s, m })))
      .filter(({ s, m }) => !onlyMissing || !results[key(s.file, m)] || results[key(s.file, m)].error);
    if (jobs.length === 0) {
      setProgress({ total: 0, done: 0, failed: 0, note: "Everything has already run. Use Re-run all to run it again." });
      return;
    }
    setProgress({ total: jobs.length, done: 0, failed: 0 });
    let stop = false;
    const worker = async () => {
      while (jobs.length && !stop) {
        const job = jobs.shift()!;
        if (!(await runOne(job.s, job.m))) stop = true;
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    setProgress((p) => p && { ...p, note: stop ? "Stopped." : "Finished." });
  };

  const rate = (k: string, r: Rating) => {
    setRatings((cur) => {
      const next = { ...cur, [k]: cur[k] === r ? undefined : r } as Record<string, Rating>;
      save(RATINGS_KEY, next);
      return next;
    });
  };

  const clearAll = () => {
    if (!window.confirm("Clear all results and ratings?")) return;
    setResults({}); setRatings({});
    save(RESULTS_KEY, {}); save(RATINGS_KEY, {});
  };

  const summary = useMemo(() => COMPARE_MODELS.map((m) => {
    const rs = COMPARE_SAMPLES.map((s) => ({ s, r: results[key(s.file, m.id)], rating: ratings[key(s.file, m.id)] }));
    const done = rs.filter((x) => x.r && x.r.costUsd != null);
    const ok = rs.filter((x) => x.r?.analysis);
    const avgCost = done.length ? done.reduce((t, x) => t + (x.r!.costUsd ?? 0), 0) / done.length : null;
    const avgSec = done.length ? done.reduce((t, x) => t + (x.r!.ms ?? 0), 0) / done.length / 1000 : null;
    const hits = ok.filter((x) => hit(x.s, x.r!.analysis)).length;
    const good = rs.filter((x) => x.rating === "good").length;
    const okR = rs.filter((x) => x.rating === "ok").length;
    const wrong = rs.filter((x) => x.rating === "wrong").length;
    const failed = rs.filter((x) => x.r?.error).length;
    return { m, done: rs.filter((x) => x.r).length, avgCost, avgSec, hits, okCount: ok.length, good, okR, wrong, failed };
  }), [results, ratings]);

  const shownModels = COMPARE_MODELS.filter((m) => enabled.includes(m.id));

  return (
    <div className="min-h-screen pb-20" style={{ background: "#F1F3F6", color: "#0E1726" }}>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-3">
          <p className="text-[17px] font-black tracking-tight">
            Sono<span style={{ color: ACCENT }}>Buddy AI</span> <span className="font-bold text-slate-400">Model comparison</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {COMPARE_MODELS.map((m) => (
              <label key={m.id} className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-[13px] font-semibold">
                <input type="checkbox" checked={enabled.includes(m.id)}
                  onChange={(e) => setEnabled((cur) => e.target.checked ? [...cur, m.id] : cur.filter((x) => x !== m.id))} />
                {m.name}
              </label>
            ))}
            <button onClick={() => void runAll(true)} disabled={running.size > 0}
              className="h-10 rounded-full px-5 text-[14px] font-bold text-white disabled:opacity-60" style={{ background: ACCENT }}>
              {running.size > 0 ? `Running… (${running.size} in progress)` : "Run missing"}
            </button>
            <button onClick={() => void runAll(false)} disabled={running.size > 0}
              className="h-10 rounded-full border border-slate-200 bg-white px-4 text-[14px] font-bold text-slate-700 disabled:opacity-60">Re-run all</button>
            <button onClick={clearAll} className="h-10 rounded-full px-3 text-[13px] font-semibold text-red-600">Clear</button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-5 py-8">
        <p className="max-w-3xl text-[14px] leading-relaxed text-slate-600">
          Each image goes through each model with the exact prompt the app uses for a real scan. A full run is 40 scans and costs
          roughly $2 in Anthropic usage. Rate each answer with ✓ / ~ / ✗; the &ldquo;keyword hit&rdquo; check is only a quick hint
          (does the answer mention the known finding?). Results stay in this browser.
        </p>
        {progress && (
          <div className="mt-4 rounded-2xl bg-white px-4 py-3" style={{ boxShadow: "0 1px 2px rgba(14,23,38,0.06)" }}>
            {progress.total > 0 && (
              <>
                <div className="flex items-center justify-between text-[14px] font-semibold">
                  <span>{running.size > 0 ? `Running ${running.size} now (each scan takes about 10–60 seconds)` : progress.note}</span>
                  <span className="tabular-nums">{progress.done} / {progress.total} done{progress.failed ? <span className="text-red-600"> · {progress.failed} failed</span> : null}</span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(3, (progress.done / progress.total) * 100)}%`, background: ACCENT }} />
                </div>
              </>
            )}
            {progress.total === 0 && <p className="text-[14px] text-slate-600">{progress.note}</p>}
          </div>
        )}
        {fatal && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-[14px] text-red-700">{fatal}</p>}

        {/* Scoreboard */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.map(({ m, done, avgCost, avgSec, hits, okCount, good, okR, wrong, failed }) => (
            <div key={m.id} className="rounded-[22px] bg-white p-5" style={{ boxShadow: "0 1px 2px rgba(14,23,38,0.06), 0 8px 24px -18px rgba(14,23,38,0.3)" }}>
              <p className="text-[11.5px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{m.name}</p>
              <p className="text-[12px] text-slate-400">{m.note} · ${m.inPerM}/${m.outPerM} per M tokens</p>
              <p className="mt-3 text-[30px] font-black tabular-nums leading-none">{avgCost == null ? "—" : `$${avgCost.toFixed(4)}`}</p>
              <p className="mt-1 text-[12.5px] text-slate-500">avg per scan · {avgSec == null ? "—" : `${avgSec.toFixed(1)}s`} avg wait</p>
              <div className="mt-3 space-y-1 text-[13px]">
                <p>Ran <b>{done}</b>/10{failed ? <span className="text-red-600"> · {failed} failed</span> : null}</p>
                <p>Keyword hits <b>{hits}</b>/{okCount}</p>
                <p>Your rating <b className="text-emerald-600">✓ {good}</b> · <b className="text-amber-600">~ {okR}</b> · <b className="text-red-600">✗ {wrong}</b></p>
                {avgCost != null && <p className="text-slate-500">1,000 scans ≈ <b className="text-slate-800">${(avgCost * 1000).toFixed(0)}</b></p>}
              </div>
            </div>
          ))}
        </div>

        {/* Per image */}
        <div className="mt-10 space-y-8">
          {COMPARE_SAMPLES.map((s) => (
            <section key={s.file} className="rounded-[24px] bg-white p-5" style={{ boxShadow: "0 1px 2px rgba(14,23,38,0.06)" }}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[19px] font-extrabold tracking-tight">{s.title}</h2>
                <p className="text-[12.5px] text-slate-500">Known answer · protocol <span className="font-mono">{s.protocolId}</span></p>
              </div>
              <div className="mt-4 grid gap-4" style={{ gridTemplateColumns: `minmax(160px, 220px) repeat(${shownModels.length}, minmax(220px, 1fr))`, overflowX: "auto" }}>
                <div>
                  <p className="mb-2 text-[11.5px] font-extrabold uppercase tracking-widest text-slate-500">Original</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/model-test/${s.file}`} alt={s.title} className="w-full rounded-xl" />
                </div>
                {shownModels.map((m) => {
                  const k = key(s.file, m.id);
                  const r = results[k];
                  const isRunning = running.has(k);
                  const a = r?.analysis;
                  return (
                    <div key={m.id} className="min-w-0">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[11.5px] font-extrabold uppercase tracking-widest text-slate-500">{m.name}</p>
                        <button onClick={() => void runOne(s, m.id)} disabled={isRunning}
                          className="text-[12px] font-bold disabled:opacity-50" style={{ color: ACCENT }}>{isRunning ? "Running…" : r ? "Re-run" : "Run"}</button>
                      </div>
                      {isRunning && !r && <div className="flex h-40 items-center justify-center rounded-xl bg-slate-50 text-[13px] text-slate-400">Analyzing…</div>}
                      {!isRunning && !r && <div className="flex h-40 items-center justify-center rounded-xl bg-slate-50 text-[13px] text-slate-400">Not run yet</div>}
                      {r?.error && (
                        <div className="rounded-xl bg-red-50 p-3 text-[12.5px] text-red-700">
                          {r.error}
                          {r.rawText && <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-[11px] text-red-900/70">{r.rawText}</pre>}
                        </div>
                      )}
                      {a && (
                        <>
                          <LabeledImage src={`/model-test/${s.file}`} labels={a.labels} />
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
                            <span className={`rounded-md px-1.5 py-0.5 font-bold ${hit(s, a) ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                              {hit(s, a) ? "keyword hit" : "no keyword"}
                            </span>
                            {a.alertLevel && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">alert: {a.alertLevel}</span>}
                          </div>
                          {a.alertMessage && <p className="mt-2 text-[12.5px] font-semibold text-slate-800">{a.alertMessage}</p>}
                          <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">{a.summary}</p>
                          <ul className="mt-2 space-y-1">
                            {(a.findings ?? []).slice(0, 4).map((f, i) => (
                              <li key={i} className="text-[12px] leading-snug text-slate-600"><b className="text-slate-800">{f.label}:</b> {f.value}</li>
                            ))}
                          </ul>
                        </>
                      )}
                      {r && r.costUsd != null && (
                        <p className="mt-2 text-[11.5px] tabular-nums text-slate-400">
                          ${r.costUsd.toFixed(4)} · {((r.ms ?? 0) / 1000).toFixed(1)}s · {r.inputTokens} in / {r.outputTokens} out
                        </p>
                      )}
                      {r && (
                        <div className="mt-2 flex gap-1.5">
                          {(["good", "ok", "wrong"] as Rating[]).map((v) => (
                            <button key={v} onClick={() => rate(k, v)}
                              className={`h-8 flex-1 rounded-lg border text-[13px] font-bold ${ratings[k] === v
                                ? v === "good" ? "border-emerald-500 bg-emerald-500 text-white" : v === "ok" ? "border-amber-500 bg-amber-500 text-white" : "border-red-500 bg-red-500 text-white"
                                : "border-slate-200 bg-white text-slate-500"}`}>
                              {v === "good" ? "✓" : v === "ok" ? "~" : "✗"}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
