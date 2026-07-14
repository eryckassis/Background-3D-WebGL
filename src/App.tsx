import WaveGrid from "./components/WaveGrid";

export default function App() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-canvas-background">
      <h1 className="sr-only">Grid tridimensional interativo</h1>
      <WaveGrid />
    </main>
  );
}
