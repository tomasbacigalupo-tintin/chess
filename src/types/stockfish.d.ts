declare module "stockfish" {
  type Engine = { listener?: (line: string) => void; sendCommand(command: string): void };
  export default function initEngine(flavor?: "lite-single" | "single" | "lite" | "full" | "asm"): Promise<Engine>;
}
