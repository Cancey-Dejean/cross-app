"use client";

import {
  Background,
  ControlButton,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

import { edgeLook, kindLabel, layout, nextItem, type Item } from "./model";

/** What each node needs to take part in the graph's keyboard navigation. */
type NodeKeys = {
  select: (id: string) => void;
  focus: (id: string, button: HTMLElement) => void;
  key: (id: string, event: KeyboardEvent) => void;
};

type VerseNode = Node<{ item: Item; selected: boolean; tabbable: boolean; keys: NodeKeys }, "verse">;

// Edges need handles; these are invisible and cannot be used.
const hidden = "!pointer-events-none !top-1/2 !left-1/2 !opacity-0";

function VerseNodeView({ data }: NodeProps<VerseNode>) {
  const { item, selected, tabbable, keys } = data;
  return (
    <>
      <Handle type="target" position={Position.Top} className={hidden} isConnectable={false} />
      <button
        type="button"
        data-item={item.id}
        aria-pressed={selected}
        // One Tab stop for the whole graph; arrow keys move between nodes.
        tabIndex={tabbable ? 0 : -1}
        onClick={() => keys.select(item.id)}
        onFocus={(event) => keys.focus(item.id, event.currentTarget)}
        onKeyDown={(event) => keys.key(item.id, event)}
        className={cn(
          "nodrag flex h-13 w-44 cursor-pointer flex-col items-center justify-center rounded-lg border border-input bg-card px-3 text-center text-card-foreground",
          item.kind === "origin" && "border-primary bg-primary text-primary-foreground",
          item.kind === "computed" && "border-dashed",
          selected && "outline-3 outline-offset-2 outline-ring",
        )}
      >
        <span className="text-sm font-semibold">{item.label}</span>
        <span className="text-xs opacity-80">{kindLabel(item.kind)}</span>
      </button>
      <Handle type="source" position={Position.Bottom} className={hidden} isConnectable={false} />
    </>
  );
}

const nodeTypes = { verse: VerseNodeView };

const MIN_ZOOM = 0.15;
const MAX_ZOOM = 1.5;
const FIT = { padding: 0.12 };

/**
 * Zoom buttons that stay focusable at the limits: React Flow's own are
 * disabled there, which drops keyboard focus to the page.
 */
function ZoomControls() {
  const flow = useReactFlow();
  const { zoom } = useViewport();
  const atMax = zoom >= MAX_ZOOM - 0.001;
  const atMin = zoom <= MIN_ZOOM + 0.001;
  return (
    <Controls showZoom={false} showFitView={false} showInteractive={false}>
      <ControlButton aria-label="Zoom in" aria-disabled={atMax} onClick={() => !atMax && void flow.zoomIn()}>
        <Plus aria-hidden className="!fill-none" />
      </ControlButton>
      <ControlButton aria-label="Zoom out" aria-disabled={atMin} onClick={() => !atMin && void flow.zoomOut()}>
        <Minus aria-hidden className="!fill-none" />
      </ControlButton>
      <ControlButton aria-label="Fit view" onClick={() => void flow.fitView(FIT)}>
        <Maximize aria-hidden className="!fill-none" />
      </ControlButton>
    </Controls>
  );
}

/** True when `inner` lies inside `outer`, `margin` pixels from its edges. */
function inside(inner: DOMRect, outer: DOMRect, margin: number) {
  return (
    inner.left >= outer.left + margin &&
    inner.right <= outer.right - margin &&
    inner.top >= outer.top + margin &&
    inner.bottom <= outer.bottom - margin
  );
}

function overlaps(a: DOMRect, b: DOMRect) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

type Props = { items: Item[]; selected: string; onSelect: (id: string) => void };

function Canvas({ items, selected, onSelect }: Props) {
  const flow = useReactFlow();
  const frame = useRef<HTMLDivElement>(null);
  // The node that Tab returns to: the last one focused, else the selected one.
  const [current, setCurrent] = useState(selected);
  const tabbable = items.some((item) => item.id === current) ? current : selected;
  const positions = useMemo(() => layout(items), [items]);

  const keys = useMemo<NodeKeys>(
    () => ({
      select: (id) => {
        setCurrent(id);
        onSelect(id);
      },
      // Bring a node focused from the keyboard into view when it is off the canvas or
      // under the controls. Not for a click: moving the node under the pointer would lose it.
      focus: (id, button) => {
        setCurrent(id);
        if (!button.matches(":focus-visible")) return;
        // Measure next frame: the browser may have scrolled the canvas to show the node,
        // which React Flow undoes, and the node would look visible meanwhile.
        requestAnimationFrame(() => {
          const canvas = frame.current;
          if (!canvas || document.activeElement !== button) return;
          const box = button.getBoundingClientRect();
          const covered = [...canvas.querySelectorAll(".react-flow__panel")].some((panel) =>
            overlaps(box, panel.getBoundingClientRect()),
          );
          if (inside(box, canvas.getBoundingClientRect(), 8) && !covered) return;
          const at = positions.get(id);
          if (at) void flow.setCenter(at.x, at.y, { zoom: flow.getZoom() });
        });
      },
      key: (id, event) => {
        const next = nextItem(items, id, event.key);
        if (!next) return;
        event.preventDefault();
        frame.current
          ?.querySelector<HTMLElement>(`[data-item="${CSS.escape(next.id)}"]`)
          ?.focus({ preventScroll: true });
      },
    }),
    [items, positions, flow, onSelect],
  );

  const { nodes, edges } = useMemo(() => {
    const nodes: VerseNode[] = items.map((item) => ({
      id: item.id,
      type: "verse",
      position: positions.get(item.id)!,
      origin: [0.5, 0.5],
      // A known size lets the view fit new nodes before they are measured.
      width: 176,
      height: 52,
      data: { item, selected: item.id === selected, tabbable: item.id === tabbable, keys },
    }));
    const edges: Edge[] = items
      .filter((item) => item.from)
      .map((item) => ({
        id: `edge-${item.id}`,
        source: item.from!,
        target: item.id,
        type: "straight",
        ...edgeLook(item.kind, item.id === selected),
      }));
    return { nodes, edges };
  }, [items, positions, selected, tabbable, keys]);

  // Refit when nodes are added or removed, not on selection.
  useEffect(() => {
    // Two frames: one for React Flow to take in the new nodes, one to fit them.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => void flow.fitView(FIT));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [items.length, flow]);

  return (
    <div ref={frame} className="size-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={FIT}
        // The button inside each node is the keyboard stop, and handles the arrow keys.
        nodesFocusable={false}
        edgesFocusable={false}
        disableKeyboardA11y
        // React Flow's own descriptions speak of moving and deleting nodes, which can't be done here.
        ariaLabelConfig={{
          "node.a11yDescription.default": "",
          "node.a11yDescription.keyboardDisabled": "",
          "edge.a11yDescription.default": "",
          "controls.ariaLabel": "Zoom",
        }}
        nodesDraggable={false}
        nodesConnectable={false}
        onEdgeClick={(_, edge) => keys.select(edge.target)}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        preventScrolling={false}
        aria-label="Cross-reference graph. Arrow keys move between passages; Enter or Space shows one. The list view shows the same references."
      >
        <Background gap={24} />
        <ZoomControls />
      </ReactFlow>
    </div>
  );
}

/** The graph: nodes are buttons; positions are not saved. */
export function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
