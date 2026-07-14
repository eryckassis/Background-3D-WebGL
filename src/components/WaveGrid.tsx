import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";

import Orchestrator from "../ThreeJS/Orchestrator";

export default function WaveGrid() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const orchestratorRef = useRef<Orchestrator | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const orchestrator = new Orchestrator(canvas);
    orchestratorRef.current = orchestrator;

    return () => {
      orchestrator.destroy();

      if (orchestratorRef.current === orchestrator) {
        orchestratorRef.current = null;
      }
    };
  }, []);

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLCanvasElement>): void => {
      orchestratorRef.current?.handlePointerMove(
        event.clientX,
        event.clientY,
      );
    },
    [],
  );

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 size-full touch-none outline-none"
      aria-label="Grid tridimensional interativo que reage ao movimento do ponteiro"
      role="img"
      onPointerMove={handlePointerMove}
    />
  );
}
