"use client";

import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { layout, type Item } from "./model";

type VerseNode = Node<{ item: Item; selected: boolean; onSelect: (id: string) => void }, "verse">;

const hidden = "!pointer-events-none !top-1/2 !left-1/2 !opacity-0";

function VerseNodeView({ data }: NodeProps<VerseNode>) {
  const { item, selected, onSelect } = data;
  return (
    <>
      <Handle type="target" position={Position.Top} className={hidden} isConnectable={false} />
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(item.id)}
        className={cn(
          "nodrag flex h-13 w-44 cursor-pointer flex-col items-center rounded-lg border border-input bg-card px-3 justify-center text-center text-card-foreground",
          item.kind === "origin" && "border-primary bg-primary text-primary-foreground",
          item.kind === "computed" && "border-dashed",
          selected && "outline-3 outline-offset-2 outline-ring",
        )}
      >
        <span className="text-sm font-semibold">{item.label}</span>
        <span className="text-xs opacity-80">
          {item.kind === "origin" ? "Starting verse" : item.kind === "computed" ? "Computed · placeholder" : "Published"}
        </span>
      </button>
      <Handle type="source" position={Position.Bottom} className={hidden} isConnectable={false} />
    </>
  );
}

const nodeTypes = { verse: VerseNodeView };

type Props = { items: Item[]; selected: string; onSelect: (id: string) => void };

function Canvas({ items, selected, onSelect }: Props) {
  const flow = useReactFlow();

  const { nodes, edges } = useMemo(() => {
    const positions = layout(items);
    const nodes: VerseNode[] = items.map((item) => ({
      id: item.id,
      type: "verse",
      position: positions.get(item.id)!,
      origin: [0.5, 0.5],
      // A known size lets the view fit new nodes before they are measured.
      width: 176,
      height: 52,
      data: { item, selected: item.id === selected, onSelect },
    }));
    const edges: Edge[] = items
      .filter((item) => item.from)
      .map((item) => {
        const active = item.id === selected;
        const computed = item.kind === "computed";
        return {
          id: `edge-${item.id}`,
          source: item.from!,
          target: item.id,
          type: "straight",
          // Solid line: published. Dashed and labeled: computed.
          label: computed ? "computed similarity" : undefined,
          style: {
            stroke: active ? "var(--primary)" : "var(--input)",
            strokeWidth: active ? 3 : 1.5,
            strokeDasharray: computed ? "8 6" : undefined,
          },
        };
      });
    return { nodes, edges };
  }, [items, selected, onSelect]);

  // Refit when the number of nodes changes, not on selection.
  useEffect(() => {
    // Two frames: one for React Flow to take in the new nodes, one to fit them.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => void flow.fitView({ padding: 0.12 }));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [items.length, flow]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.12 }}
      // The button inside each node is the one keyboard stop.
      nodesFocusable={false}
      edgesFocusable={false}
      nodesDraggable={false}
      nodesConnectable={false}
      onEdgeClick={(_, edge) => onSelect(edge.target)}
      minZoom={0.15}
      maxZoom={1.5}
      preventScrolling={false}
      aria-label="Cross-reference graph. The list view shows the same references."
    >
      <Background gap={24} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}

export function Graph(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
