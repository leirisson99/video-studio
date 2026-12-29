import { describe, expect, it } from "vitest";
import { detectorDeFala, refinarPalavras } from "./energia.js";

// passo 0,1s: ruído até 0,8s; fala de 0,8 a 2,0s; ruído depois até 4s
const db = Array.from({ length: 40 }, (_, i) => (i >= 8 && i < 20 ? -30 : -55));
const energia = { passo: 0.1, db };

describe("detectorDeFala", () => {
  it("exige energia sustentada", () => {
    const f = detectorDeFala(energia);
    expect(f.desde(8)).toBe(true);
    expect(f.desde(2)).toBe(false);
    expect(f.ate(19)).toBe(true);
    expect(f.ate(25)).toBe(false);
  });
});

describe("refinarPalavras", () => {
  it("encolhe a palavra esticada sobre o silêncio depois dela", () => {
    const [p] = refinarPalavras([{ palavra: "vaga.", inicio: 1.4, fim: 3.5 }], energia);
    expect(p.inicio).toBe(1.4);
    expect(p.fim).toBeCloseTo(2.04, 2);
  });
  it("encolhe a palavra esticada sobre o silêncio antes dela", () => {
    const [p] = refinarPalavras([{ palavra: "Passei", inicio: 0, fim: 1.3 }], energia);
    expect(p.inicio).toBeCloseTo(0.76, 2);
    expect(p.fim).toBe(1.3);
  });
  it("não mexe em palavras curtas nem em palavras inteiramente sobre a fala", () => {
    const curta = { palavra: "o", inicio: 3, fim: 3.1 };
    expect(refinarPalavras([curta], energia)[0]).toEqual(curta);
    const boa = { palavra: "alô", inicio: 1.0, fim: 1.5 };
    expect(refinarPalavras([boa], energia)[0]).toEqual(boa);
  });
  it("palavra sem energia clara fica como está", () => {
    const muda = { palavra: "x", inicio: 3, fim: 3.8 };
    expect(refinarPalavras([muda], energia)[0]).toEqual(muda);
  });
});
