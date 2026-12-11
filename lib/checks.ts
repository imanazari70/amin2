/** Delade punktlista – används av både server- och klientkomponenter. */
export const CHECKS = [
  { id: "fukt", name: "Fukt och vattenskador", why: "Badrum, källare och kök utan dokumenterat tätskikt." },
  { id: "stammar", name: "Stambyte", why: "Rör äldre än ~50 år kan ge en stor avgiftshöjning." },
  { id: "brf", name: "Föreningens ekonomi", why: "Lån per m², underhållsplan och planerade avgiftshöjningar." },
  { id: "el", name: "Elsystem", why: "Gammal el utan jordade uttag eller jordfelsbrytare." },
  { id: "asbest", name: "Asbest och PCB", why: "Vanligt i hus byggda 1956–1980." },
  { id: "radon", name: "Radon och blåbetong", why: "Senaste mätning och byggmaterial." },
  { id: "tak", name: "Tak, fasad och dränering", why: "Livslängd och planerade renoveringar." },
  { id: "ventilation", name: "Ventilation", why: "Senaste OVK-besiktning och anmärkningar." },
] as const;
