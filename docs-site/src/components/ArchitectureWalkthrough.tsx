import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Background,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  getBezierPath,
  getNodesBounds,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";
import "./architecture-walkthrough.css";

type NodeData = {
  title: string;
  category: string;
  description: string;
  emphasized?: boolean;
  muted?: boolean;
};

type FlowNode = Node<NodeData, "architecture">;
type EdgeData = {
  label: string;
  labelOffset?: number;
  emphasized?: boolean;
  muted?: boolean;
};
type FlowEdge = Edge<EdgeData, "labeled">;

const baseNodes: FlowNode[] = [
  {
    id: "cli",
    type: "architecture",
    position: { x: 0, y: 170 },
    data: {
      title: "CLI",
      category: "Entry point",
      description: "Command line options and output paths",
    },
  },
  {
    id: "insights",
    type: "architecture",
    position: { x: 320, y: 170 },
    data: {
      title: "Report plan",
      category: "Orchestration",
      description: "Select repositories and requested insights",
    },
  },
  {
    id: "registry",
    type: "architecture",
    position: { x: 640, y: 170 },
    data: {
      title: "Source registry",
      category: "Shared acquisition",
      description: "Deduplicate and dispatch required source requests",
    },
  },
  {
    id: "git-source",
    type: "architecture",
    position: { x: 640, y: 5 },
    data: {
      title: "Git history",
      category: "Source",
      description: "Local checkout or fetched bare mirror",
    },
  },
  {
    id: "github-source",
    type: "architecture",
    position: { x: 640, y: 335 },
    data: {
      title: "GitHub",
      category: "Source",
      description: "Pull requests, reviews, and available comments",
    },
  },
  {
    id: "git-collector",
    type: "architecture",
    position: { x: 960, y: 70 },
    data: {
      title: "Git collector",
      category: "Collector",
      description: "Normalize commits, diffs, and file snapshots",
    },
  },
  {
    id: "github-collector",
    type: "architecture",
    position: { x: 960, y: 270 },
    data: {
      title: "GitHub collector",
      category: "Collector",
      description: "Fetch through authenticated GitHub access",
    },
  },
  {
    id: "dataset",
    type: "architecture",
    position: { x: 1280, y: 170 },
    data: {
      title: "SQLite dataset",
      category: "Reusable facts",
      description: "Local, repository-scoped collection",
    },
  },
  {
    id: "analysis",
    type: "architecture",
    position: { x: 1600, y: 170 },
    data: {
      title: "Analyses",
      category: "Insight modules",
      description: "Compute results from stored facts; no source I/O",
    },
  },
  {
    id: "json",
    type: "architecture",
    position: { x: 1920, y: 170 },
    data: {
      title: "JSON bundle",
      category: "Portable output",
      description: "Save, inspect, or process the analysis results",
    },
  },
  {
    id: "renderer",
    type: "architecture",
    position: { x: 2240, y: 170 },
    data: {
      title: "Renderers",
      category: "Optional presentation",
      description: "Compose supported saved insight results",
    },
  },
  {
    id: "html",
    type: "architecture",
    position: { x: 2560, y: 170 },
    data: {
      title: "Standalone HTML",
      category: "Optional output",
      description: "Open or share the report offline",
    },
  },
  {
    id: "direct-command",
    type: "architecture",
    position: { x: 320, y: 520 },
    data: {
      title: "Direct PR report",
      category: "Shortcut command",
      description: "github-pr-activity skips the reusable dataset pipeline",
    },
  },
  {
    id: "direct-github",
    type: "architecture",
    position: { x: 640, y: 520 },
    data: {
      title: "GitHub + local cache",
      category: "Direct source path",
      description: "Fetch, resume, or reuse cached pull-request data",
    },
  },
  {
    id: "direct-aggregate",
    type: "architecture",
    position: { x: 960, y: 520 },
    data: {
      title: "Activity aggregation",
      category: "Direct analysis",
      description: "Aggregate the selected PR activity date range",
    },
  },
  {
    id: "direct-html",
    type: "architecture",
    position: { x: 1280, y: 520 },
    data: {
      title: "Standalone HTML",
      category: "Direct output",
      description: "Write the report directly",
    },
  },
];

const baseEdges: FlowEdge[] = [
  { id: "cli-plan", source: "cli", target: "insights", data: { label: "run" } },
  {
    id: "plan-registry",
    source: "insights",
    target: "registry",
    data: { label: "required sources" },
  },
  {
    id: "registry-git",
    source: "registry",
    target: "git-collector",
    data: { label: "Git history", labelOffset: -28 },
  },
  {
    id: "registry-github",
    source: "registry",
    target: "github-collector",
    data: { label: "PR data", labelOffset: 28 },
  },
  {
    id: "git-local",
    source: "git-source",
    target: "git-collector",
    data: { label: "read or fetch", labelOffset: -18 },
  },
  {
    id: "github-source",
    source: "github-source",
    target: "github-collector",
    data: { label: "authenticated API", labelOffset: -36 },
  },
  {
    id: "git-dataset",
    source: "git-collector",
    target: "dataset",
    data: { label: "normalized facts", labelOffset: -22 },
  },
  {
    id: "github-dataset",
    source: "github-collector",
    target: "dataset",
    data: { label: "PRs and discussions", labelOffset: -36 },
  },
  {
    id: "dataset-analysis",
    source: "dataset",
    target: "analysis",
    data: { label: "read locally" },
  },
  {
    id: "analysis-json",
    source: "analysis",
    target: "json",
    data: { label: "results" },
  },
  {
    id: "json-renderer",
    source: "json",
    target: "renderer",
    data: { label: "saved result" },
  },
  {
    id: "renderer-html",
    source: "renderer",
    target: "html",
    data: { label: "optional render" },
  },
  {
    id: "cli-direct",
    source: "cli",
    target: "direct-command",
    data: { label: "report github-pr-activity", labelOffset: -26 },
  },
  {
    id: "direct-github",
    source: "direct-command",
    target: "direct-github",
    data: { label: "fetch / cache" },
  },
  {
    id: "direct-aggregate",
    source: "direct-github",
    target: "direct-aggregate",
    data: { label: "PR records" },
  },
  {
    id: "direct-html",
    source: "direct-aggregate",
    target: "direct-html",
    data: { label: "render directly" },
  },
];

const steps = [
  {
    title: "1. Choose an entry point",
    nodes: ["cli", "insights", "registry"],
    edges: ["cli-plan", "plan-registry"],
    description:
      "The run command loads a report plan, resolves repositories and insights, then asks each insight which source facts it needs. Shared source requests are collected once per repository.",
    sources: [
      ["CLI commands", "https://github.com/Jumace/repocrumbs/blob/main/src/repo-cli.ts"],
      ["Run-plan orchestration", "https://github.com/Jumace/repocrumbs/blob/main/src/run-plan.ts"],
    ],
  },
  {
    title: "2. Resolve source requirements",
    nodes: ["registry", "git-source", "github-source", "git-collector", "github-collector"],
    edges: ["registry-git", "registry-github", "git-local", "github-source"],
    description:
      "The shared source registry dispatches Git-history requests and GitHub pull-request requests. Git history comes from a matching checkout when available; otherwise selected refs can be fetched into a dataset-scoped bare mirror. GitHub access uses the authenticated gh CLI.",
    sources: [
      ["Source registry", "https://github.com/Jumace/repocrumbs/blob/main/src/collection/source-registry.ts"],
      ["Git collector", "https://github.com/Jumace/repocrumbs/blob/main/src/collection/git.ts"],
      ["Remote Git collector", "https://github.com/Jumace/repocrumbs/blob/main/src/collection/remote-git.ts"],
      ["GitHub retrieval", "https://github.com/Jumace/repocrumbs/blob/main/src/github.ts"],
    ],
  },
  {
    title: "3. Persist and reuse facts",
    nodes: ["git-collector", "github-collector", "dataset"],
    edges: ["git-dataset", "github-dataset"],
    description:
      "Collectors normalize what they read and persist it in the local SQLite dataset. Repeated Git collection skips commits already stored; GitHub snapshots can be reused or refreshed.",
    sources: [
      ["SQLite dataset", "https://github.com/Jumace/repocrumbs/tree/main/src/dataset"],
      ["Dataset interface", "https://github.com/Jumace/repocrumbs/blob/main/src/domain/history.ts"],
    ],
  },
  {
    title: "4. Analyze without fetching",
    nodes: ["dataset", "analysis", "json"],
    edges: ["dataset-analysis", "analysis-json"],
    description:
      "Insight analyses read the dataset and emit JSON. They do not fetch GitHub or walk Git history. A report plan can run several insights and preserve per-repository results and errors in one bundle.",
    sources: [
      ["Insight modules", "https://github.com/Jumace/repocrumbs/tree/main/src/insights"],
      ["Report bundle orchestration", "https://github.com/Jumace/repocrumbs/blob/main/src/run-plan.ts"],
    ],
  },
  {
    title: "5. Render saved results (optional)",
    nodes: ["json", "renderer", "html"],
    edges: ["json-renderer", "renderer-html"],
    description:
      "Supported renderers consume saved analysis results and produce standalone HTML. Rendering is a separate step, so the report can be regenerated without collecting source facts again.",
    sources: [
      ["Report-bundle renderer", "https://github.com/Jumace/repocrumbs/blob/main/src/render/report-bundle.ts"],
      ["Insight renderers", "https://github.com/Jumace/repocrumbs/tree/main/src/insights"],
    ],
  },
  {
    title: "6. Take the direct PR-report path",
    nodes: ["cli", "direct-command", "direct-github", "direct-aggregate", "direct-html"],
    edges: ["cli-direct", "direct-github", "direct-aggregate", "direct-html"],
    description:
      "The github-pr-activity report command is a shortcut: it fetches or resumes cached GitHub data, aggregates the chosen date range, and writes standalone HTML. It does not use the reusable SQLite dataset and JSON-bundle path above.",
    sources: [
      ["Direct report command", "https://github.com/Jumace/repocrumbs/blob/main/src/github-report-command.ts"],
      ["GitHub retrieval", "https://github.com/Jumace/repocrumbs/blob/main/src/github.ts"],
    ],
  },
] as const;

function ArchitectureNode({ data }: NodeProps<FlowNode>) {
  return (
    <div
      className={[
        "architecture-node",
        data.emphasized ? "is-emphasized" : "",
        data.muted ? "is-muted" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Handle type="target" position={Position.Left} aria-label="Incoming connection" />
      <span className="architecture-node-category">{data.category}</span>
      <strong>{data.title}</strong>
      <span className="architecture-node-description">{data.description}</span>
      <Handle type="source" position={Position.Right} aria-label="Outgoing connection" />
    </div>
  );
}

function LabeledEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps<FlowEdge>) {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const dx = targetX - sourceX;
  const dy = targetY - sourceY;
  const length = Math.hypot(dx, dy) || 1;
  const offset = data?.labelOffset ?? 18;
  const labelOffsetX = (-dy / length) * offset;
  const labelOffsetY = (dx / length) * offset;

  return (
    <>
      <path
        id={id}
        className="react-flow__edge-path"
        d={edgePath}
        markerEnd={markerEnd}
        style={style}
      />
      {data?.label && (
        <EdgeLabelRenderer>
          <span
            className={`architecture-edge-label ${data.emphasized ? "is-emphasized" : ""} ${data.muted ? "is-muted" : ""}`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX + labelOffsetX}px, ${labelY + labelOffsetY}px)`,
            }}
            aria-hidden="true"
          >
            {data.label}
          </span>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const nodeTypes = { architecture: ArchitectureNode };
const edgeTypes = { labeled: LabeledEdge };

function usePrefersReducedMotion() {
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return reducedMotion;
}

function CameraController({
  activeStep,
  ready,
}: {
  activeStep: number | null;
  ready: boolean;
}) {
  const { fitBounds, fitView } = useReactFlow<FlowNode, FlowEdge>();
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      if (activeStep === null) {
        void fitView({
          padding: 0.18,
          duration: reducedMotion ? 0 : 550,
          minZoom: 0.25,
          maxZoom: 1,
        });
        return;
      }

      const step = steps[activeStep];
      const stepNodeIds = new Set<string>(step.nodes);
      const relevantNodes = baseNodes.filter((node) => stepNodeIds.has(node.id));
      if (relevantNodes.length) {
        const bounds = getNodesBounds(
          relevantNodes.map((node) => ({
            ...node,
            width: 205,
            height: 102,
          })),
        );
        void fitBounds(
          {
            x: bounds.x - 48,
            y: bounds.y - 42,
            width: bounds.width + 96,
            height: bounds.height + 84,
          },
          {
          padding: 0.08,
          duration: reducedMotion ? 0 : 500,
          },
        );
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeStep, fitBounds, fitView, ready, reducedMotion]);

  return null;
}

function KeyboardPanController({
  containerRef,
}: {
  containerRef: { current: HTMLDivElement | null };
}) {
  const { getViewport, setViewport } = useReactFlow<FlowNode, FlowEdge>();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("button, a, input, textarea, select")
      ) return;

      event.preventDefault();
      event.stopPropagation();
      const viewport = getViewport();
      const movement = {
        ArrowUp: { x: 0, y: 80 },
        ArrowDown: { x: 0, y: -80 },
        ArrowLeft: { x: 80, y: 0 },
        ArrowRight: { x: -80, y: 0 },
      }[event.key];
      if (!movement) return;
      void setViewport(
        { ...viewport, x: viewport.x + movement.x, y: viewport.y + movement.y },
        { duration: 120 },
      );
    };

    container.addEventListener("keydown", handleKeyDown);
    return () => container.removeEventListener("keydown", handleKeyDown);
  }, [containerRef, getViewport, setViewport]);

  return null;
}

function WalkthroughCanvas({ activeStep }: { activeStep: number | null }) {
  const [ready, setReady] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeNodeIds = useMemo(
    () => new Set<string>(activeStep === null ? [] : steps[activeStep].nodes),
    [activeStep],
  );
  const activeEdgeIds = useMemo(
    () => new Set<string>(activeStep === null ? [] : steps[activeStep].edges),
    [activeStep],
  );
  const nodes = useMemo(
    () =>
      baseNodes.map((node) => ({
        ...node,
        data: {
          ...node.data,
          emphasized: activeNodeIds.has(node.id),
          muted: activeStep !== null && !activeNodeIds.has(node.id),
        },
      })),
    [activeNodeIds, activeStep],
  );
  const edges = useMemo(
    () =>
      baseEdges.map((edge) => {
        const emphasized = activeEdgeIds.has(edge.id);
        return {
          ...edge,
          type: "labeled" as const,
          animated: emphasized,
          data: {
            ...edge.data,
            emphasized,
            muted: activeStep !== null && !emphasized,
          },
          style: {
            stroke: emphasized ? "var(--sl-color-purple)" : "var(--sl-color-gray-3)",
            strokeWidth: emphasized ? 3 : 1.5,
          },
        };
      }),
    [activeEdgeIds, activeStep],
  );

  return (
    <div
      ref={containerRef}
      className="architecture-flow-canvas"
      role="region"
      tabIndex={0}
      aria-label="Interactive RepoCrumbs architecture diagram"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        zoomOnScroll
        minZoom={0.22}
        maxZoom={1.5}
        proOptions={{ hideAttribution: false }}
        fitView={false}
        aria-label="RepoCrumbs architecture graph. Use the step controls below to focus each path."
        onInit={() => setReady(true)}
      >
        <Background color="var(--sl-color-gray-4)" gap={22} size={1} />
        <Controls
          position="bottom-right"
          showInteractive={false}
          aria-label="Diagram zoom and overview controls"
        />
        <CameraController activeStep={activeStep} ready={ready} />
        <KeyboardPanController containerRef={containerRef} />
      </ReactFlow>
    </div>
  );
}

export default function ArchitectureWalkthrough() {
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const [focusedStep, setFocusedStep] = useState(0);
  const stepButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectStep = useCallback((index: number) => {
    setFocusedStep(index);
    setActiveStep((selected) => (selected === index ? null : index));
  }, []);

  const handleStepKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const keys: Record<string, number> = {
        ArrowDown: 1,
        ArrowRight: 1,
        ArrowUp: -1,
        ArrowLeft: -1,
      };
      const currentButton = (event.target as HTMLElement).closest<HTMLButtonElement>(
        ".architecture-step-button",
      );
      if (!currentButton) return;

      let nextStep: number;
      if (event.key === "Home") nextStep = 0;
      else if (event.key === "End") nextStep = steps.length - 1;
      else if (event.key in keys) {
        nextStep = Math.max(
          0,
          Math.min(
            steps.length - 1,
            Number(currentButton.dataset.stepIndex) + keys[event.key],
          ),
        );
      } else return;

      event.preventDefault();
      setFocusedStep(nextStep);
      setActiveStep(nextStep);
      stepButtonRefs.current[nextStep]?.focus();
    },
    [],
  );

  const goToStep = useCallback((index: number) => {
    setActiveStep(Math.max(0, Math.min(steps.length - 1, index)));
  }, []);

  const currentStep = activeStep === null ? null : steps[activeStep];

  return (
    <section className="architecture-walkthrough" aria-label="Guided architecture diagram">
      <div className="architecture-walkthrough-heading">
        <div>
          <p className="architecture-kicker">Explore the system</p>
          <h3>Follow a path through RepoCrumbs</h3>
          <p>
            Start with the full system. Choose a numbered step to zoom in; choose
            it again to return to the overview. Focus the diagram and use arrow
            keys or drag to pan; use the controls to zoom. Arrow keys on the
            numbered steps move between stages.
          </p>
        </div>
        <span className="architecture-overview-status" aria-live="polite">
          {activeStep === null
            ? "Overview · no step selected"
            : `Step ${activeStep + 1} of ${steps.length}`}
        </span>
      </div>

      <WalkthroughCanvas activeStep={activeStep} />

      <div className="architecture-walkthrough-controls">
        <div
          className="architecture-step-buttons"
          role="group"
          aria-label="Architecture steps"
          onKeyDown={handleStepKeyDown}
        >
          {steps.map((step, index) => (
            <button
              className="architecture-step-button"
              type="button"
              key={step.title}
              data-step-index={index}
              tabIndex={focusedStep === index ? 0 : -1}
              aria-pressed={activeStep === index}
              ref={(button) => {
                stepButtonRefs.current[index] = button;
              }}
              onClick={() => selectStep(index)}
            >
              <span className="architecture-step-number">{index + 1}</span>
              <span>{step.title.replace(/^\d+\.\s*/, "")}</span>
            </button>
          ))}
        </div>
        <div className="architecture-navigation-buttons">
          <button
            type="button"
            className="architecture-control-button"
            onClick={() => goToStep((activeStep ?? 0) - 1)}
            disabled={activeStep === null || activeStep === 0}
          >
            Back
          </button>
          <button
            type="button"
            className="architecture-control-button"
            onClick={() => goToStep((activeStep ?? -1) + 1)}
            disabled={activeStep === steps.length - 1}
          >
            Next
          </button>
          <button
            type="button"
            className="architecture-control-button"
            onClick={() => setActiveStep(null)}
            disabled={activeStep === null}
          >
            Reset overview
          </button>
        </div>
        <p className="architecture-keyboard-hint">
          In the step list, use arrow keys to move between steps, or Home/End to
          jump to the first/last step.
        </p>
      </div>

      <div className="architecture-step-explanation" aria-live="polite" aria-atomic="true">
        {currentStep ? (
          <>
            <h4>{currentStep.title}</h4>
            <p>{currentStep.description}</p>
            <p className="architecture-source-links">
              <strong>Source:</strong>{" "}
              {currentStep.sources.map(([label, href], index) => (
                <span key={href}>
                  {index > 0 ? " · " : ""}
                  <a href={href}>{label}</a>
                </span>
              ))}
            </p>
          </>
        ) : (
          <>
            <h4>Overview</h4>
            <p>
              RepoCrumbs has a reusable plan-driven path and a separate direct
              GitHub PR-report shortcut. The numbered steps below focus each path
              while keeping the rest of the system in view.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
