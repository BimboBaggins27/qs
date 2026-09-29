/* QS - default rates library: market-related Gauteng sell rates (2026), supply and apply/fix, excl. VAT.
   Each company edits these to its own on the Rates tab. `slots` says which room finish a rate can be used for. */
(function (root) {
  "use strict";
  const RATES = [
    // Painting
    { id: "p-wall-ls", trade: "Painting", name: "Walls - prepare, spot prime, 2 coats low-sheen acrylic", unit: "m²", rate: 62, slots: ["walls"] },
    { id: "p-wall-pem", trade: "Painting", name: "Walls - Plascon PEM 1000 system (PP 700 + 2 coats)", unit: "m²", rate: 68, slots: ["walls"] },
    { id: "p-wall-matt", trade: "Painting", name: "Walls - 2 coats contractors matt", unit: "m²", rate: 48, slots: ["walls"] },
    { id: "p-ceil", trade: "Painting", name: "Ceiling - fill, spot prime, 2 coats ceiling white", unit: "m²", rate: 46, slots: ["ceiling"] },
    { id: "p-door", trade: "Painting", name: "Doors both faces - 2 coats enamel", unit: "No", rate: 420, slots: ["doors"] },
    { id: "p-frame", trade: "Painting", name: "Door frames - 2 coats enamel", unit: "No", rate: 185, slots: ["frames"] },
    { id: "p-skirt", trade: "Painting", name: "Skirting - 2 coats enamel", unit: "lm", rate: 38, slots: ["skirting"] },
    { id: "p-corn", trade: "Painting", name: "Cornice - 2 coats ceiling white", unit: "lm", rate: 22, slots: ["cornice"] },
    // Flooring
    { id: "f-tile", trade: "Flooring", name: "Ceramic floor tiles supplied and laid (tile allowance R250/m²)", unit: "m²", rate: 520, slots: ["floor"] },
    { id: "f-porc", trade: "Flooring", name: "Porcelain floor tiles supplied and laid (tile allowance R400/m²)", unit: "m²", rate: 720, slots: ["floor"] },
    { id: "f-vinyl", trade: "Flooring", name: "Vinyl plank flooring supplied and laid", unit: "m²", rate: 420, slots: ["floor"] },
    { id: "f-carpet", trade: "Flooring", name: "Carpet tiles supplied and laid", unit: "m²", rate: 380, slots: ["floor"] },
    { id: "f-screed", trade: "Flooring", name: "Levelling screed 25-40 mm", unit: "m²", rate: 185, slots: ["floor"] },
    { id: "f-epoxy", trade: "Flooring", name: "Epoxy floor coating, 2 coats", unit: "m²", rate: 310, slots: ["floor"] },
    // Ceilings, skirting, cornice
    { id: "c-board", trade: "Ceilings", name: "Gypsum ceiling boards, taped and skimmed, on brandering", unit: "m²", rate: 395, slots: ["ceiling"] },
    { id: "c-tile", trade: "Ceilings", name: "Replace suspended ceiling tiles (600 x 600)", unit: "m²", rate: 260, slots: ["ceiling"] },
    { id: "s-timber", trade: "Joinery", name: "Timber skirting supplied and fixed, primed", unit: "lm", rate: 145, slots: ["skirting"] },
    { id: "s-cornice", trade: "Ceilings", name: "Gypsum cornice supplied and fixed", unit: "lm", rate: 95, slots: ["cornice"] },
    // Walls
    { id: "w-plaster", trade: "Walls", name: "Replaster walls, 15 mm, wood-float finish", unit: "m²", rate: 165, slots: ["walls"] },
    { id: "w-skim", trade: "Walls", name: "Skim coat walls", unit: "m²", rate: 95, slots: ["walls"] },
    { id: "w-wallpaper", trade: "Walls", name: "Wallpaper supplied and hung (paper allowance R180/m²)", unit: "m²", rate: 360, slots: ["walls"] },
    { id: "w-wp", trade: "Walls", name: "Waterproofing to wet areas (walls or floor), 2 coats + membrane at joints", unit: "m²", rate: 240, slots: ["walls", "floor"] },
    // Doors
    { id: "d-replace", trade: "Joinery", name: "Replace internal door, hung, with lockset", unit: "No", rate: 2850, slots: ["doors"] },
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = RATES;
  else root.QS_DEFAULT_RATES = RATES;
})(typeof window !== "undefined" ? window : globalThis);
