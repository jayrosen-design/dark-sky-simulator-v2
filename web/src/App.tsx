import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { DataContext, type DataPackage } from "./state/model";
import { linkNotice } from "./shared/share";
import { setDataBuilt, useStore, type Tab } from "./state/store";
import { loadEngine, loadInt8, loadLin16, loadLog16 } from "./data/load";
import { arrowKeys, UncalibratedBadge } from "./components/ui";
import ScenarioPanel from "./components/ScenarioPanel";
import SitesPanel from "./components/SitesPanel";
import EconomicsPanel from "./components/EconomicsPanel";
import BriefPanel from "./components/BriefPanel";
import About from "./components/About";
import ErrorBoundary from "./shared/ErrorBoundary";
import CostHud from "./components/CostHud";

const mapView = import("./components/MapView");   // the map is always shown: fetch its code while the data loads
const MapView = lazy(() => mapView);
const ObservatoryPanel = lazy(() => import("./components/ObservatoryPanel"));
const BuildTray = lazy(() => import("./components/BuildTray"));
const StargazePanel = lazy(() => import("./components/StargazePanel"));
const AiPanel = lazy(() => import("./components/AiPanel"));
const AccuracyPanel = lazy(() => import("./components/AccuracyPanel"));
const LevyPanel = lazy(() => import("./components/LevyPanel"));
const UfPanel = lazy(() => import("./components/UfPanel"));

const TABS: { value: Tab; label: string }[] = [
  { value: "scenario", label: "Scenario" }, { value: "sites", label: "Sites" }, { value: "economics", label: "Costs" },
  { value: "observatory", label: "Observatory" }, { value: "stargaze", label: "Stargaze" }, { value: "ai", label: "AI" }, { value: "accuracy", label: "Accuracy" }, { value: "brief", label: "Brief" },
  { value: "levy", label: "Levy" }, { value: "uf", label: "UF" },
];

export default function App() {
  const [data, setData] = useState<DataPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const buildOpen = useStore((s) => s.buildOpen);
  const setBuildOpen = useStore((s) => s.setBuildOpen);
  // Closing build mode puts the keyboard back on the button that opened it.
  const buildButton = useRef<HTMLButtonElement>(null), wasBuilding = useRef(false);
  useEffect(() => { if (wasBuilding.current && !buildOpen) buildButton.current?.focus(); wasBuilding.current = buildOpen; }, [buildOpen]);
  const planner = tab !== "observatory" && tab !== "stargaze" && tab !== "ai" && tab !== "accuracy" && tab !== "uf"; // lighting-scenario tabs (budget + build mode)

  useEffect(() => {
    (async () => {
      const e = await loadEngine();
      setDataBuilt(e.built);
      const [base] = await loadLog16(e.files.baseline_a15);
      setData({ e, base15: base, evening15: null, basis: null, growth30: null, fixCat15: null, county15: null });
      // Heavier layers load after first paint so the baseline map opens fast on a phone.
      const [basis, [evening], [growth], cats, county] = await Promise.all([loadLog16(e.files.basis_a30), loadLog16(e.files.baseline_evening_a15), loadLin16(e.files.growth_a30),
        loadLin16(e.files.fixtures_cat_a15), loadInt8(e.files.county_a15.file)]);
      setData((d) => (d ? { ...d, basis, evening15: evening, growth30: growth, fixCat15: cats, county15: county } : d));
    })().catch((err) => setError(String(err)));
  }, []);

  if (error) return <div role="alert" className="p-6 text-red-400">Failed to load data package: {error}</div>;
  if (!data) return <div role="status" className="flex h-dvh items-center justify-center text-star-300">Loading Dark Sky Simulator…</div>;

  const notice = linkNotice(data.e.built);
  return (
    <DataContext.Provider value={data}>
      <div className="flex h-dvh flex-col">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-700 bg-ink-950 px-3 py-2">
          <h1 className="text-base font-semibold tracking-tight">Dark Sky Simulator <span className="text-star-500">v2.0</span></h1>
          <span className="hidden text-xs text-star-500 sm:inline">Alachua, Levy + 6 neighboring counties, Florida</span>
          <UncalibratedBadge />
          <button onClick={() => setAbout(true)} className="ml-auto rounded-md border border-ink-600 px-2 py-0.5 text-xs text-star-300 hover:bg-ink-800">About & data</button>
        </header>
        {notice && <p role="status" className="bg-amber-400/10 px-3 py-1 text-xs text-amber-400">{notice}</p>}
        <main className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="relative h-[42dvh] shrink-0 md:order-2 md:h-auto md:flex-1">
            <ErrorBoundary label="map"><Suspense fallback={<div className="h-full w-full bg-ink-900" />}><MapView /></Suspense></ErrorBoundary>
            {!buildOpen && planner && (
              // Under the budget on narrow maps, where the bottom edge belongs to the legend and the map credits.
              <button ref={buildButton} onClick={() => setBuildOpen(true)}
                className="absolute right-2 top-[6.5rem] z-10 rounded-full border border-amber-400 bg-ink-950/90 px-3 py-1 text-xs font-semibold text-amber-400 shadow-lg backdrop-blur hover:bg-amber-400 hover:text-ink-950 xl:bottom-10 xl:left-1/2 xl:right-auto xl:top-auto xl:-translate-x-1/2 xl:px-4 xl:py-1.5 xl:text-sm">
                Build mode<span className="hidden xl:inline"> · choose fixtures</span>
              </button>
            )}
            {planner && data.basis && <ErrorBoundary label="budget"><CostHud /></ErrorBoundary>}
            {buildOpen && planner && <ErrorBoundary label="build"><Suspense fallback={null}><BuildTray /></Suspense></ErrorBoundary>}
          </div>
          <div className="flex min-h-0 flex-1 flex-col border-ink-700 md:order-1 md:w-[420px] md:flex-none md:border-r">
            <div className="flex shrink-0 flex-wrap gap-1 border-b border-ink-700 bg-ink-950 px-2 py-1.5" role="tablist" aria-label="Modules" onKeyDown={arrowKeys}>
              {TABS.map((t) => (
                <button key={t.value} id={`tab-${t.value}`} role="tab" aria-selected={tab === t.value} aria-controls="module" tabIndex={tab === t.value ? 0 : -1} onClick={() => setTab(t.value)}
                  className={`whitespace-nowrap rounded-md px-1.5 py-1 text-sm ${tab === t.value ? "bg-ink-700 text-star-100" : "text-star-500 hover:text-star-300"}`}>{t.label}</button>
              ))}
            </div>
            {/* keyed: each tab opens scrolled to its top */}
            <div key={tab} id="module" className="min-h-0 flex-1 overflow-y-auto p-3" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
              <ErrorBoundary label={TABS.find((t) => t.value === tab)?.label ?? tab}>
                {tab === "scenario" && <ScenarioPanel />}
                {tab === "sites" && <SitesPanel />}
                {tab === "economics" && <EconomicsPanel />}
                {tab === "observatory" && <Suspense fallback={null}><ObservatoryPanel /></Suspense>}
                {tab === "stargaze" && <Suspense fallback={null}><StargazePanel /></Suspense>}
                {tab === "ai" && <Suspense fallback={null}><AiPanel /></Suspense>}
                {tab === "accuracy" && <Suspense fallback={null}><AccuracyPanel /></Suspense>}
                {tab === "brief" && <BriefPanel />}
                {tab === "levy" && <Suspense fallback={null}><LevyPanel /></Suspense>}
                {tab === "uf" && <Suspense fallback={null}><UfPanel /></Suspense>}
              </ErrorBoundary>
            </div>
          </div>
        </main>
      </div>
      {about && <About onClose={() => setAbout(false)} onAccuracy={() => { setAbout(false); setTab("accuracy"); }} />}
    </DataContext.Provider>
  );
}
