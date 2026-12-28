/* Piktogramy branż, widoczne wyłącznie na kartach bez rzutu i oznaczeń. */
function branchSymbol(branch) {
  const drawings = {
    e: '<rect x="44" y="12" width="104" height="110" rx="14" fill="white"/><rect x="51" y="19" width="90" height="96" rx="9" stroke-width="1.5"/><circle cx="96" cy="67" r="36" fill="var(--wash)"/><circle cx="96" cy="67" r="30" fill="#fff" stroke-width="1.6"/><path d="M92 37v6h8v-6m-8 60v-6h8v6"/><circle cx="83" cy="67" r="4" fill="currentColor"/><circle cx="109" cy="67" r="4" fill="currentColor"/><circle cx="96" cy="55" r="3" stroke-width="1.7"/><path d="M161 44h20l-11 20h12l-23 27 5-21h-14z" fill="var(--wash)"/>',
    h: '<g fill="white"><path d="M21 57h22l12-10h36l12 10h19c26 0 39 15 39 37h-21c0-11-7-17-18-17h-19l-12 9H55l-12-9H21z"/><rect x="14" y="48" width="13" height="38" rx="3"/><rect x="133" y="92" width="34" height="9" rx="3"/><path d="M66 31v13h14V31z"/><rect x="58" y="38" width="30" height="9" rx="2" fill="var(--wash)"/><rect x="39" y="21" width="68" height="10" rx="5" fill="var(--wash)"/></g><path d="M35 64h12l11-10h30l11 10h21q27 0 32 19M19 54v22m120 20h21" stroke-width="1.5"/><path d="M150 108c0 0-7 9-7 13a7 7 0 0 0 14 0c0-4-7-13-7-13z" fill="var(--wash)"/>',
    r:
      '<rect x="39" y="14" width="106" height="106" rx="14" fill="white"/><circle cx="92" cy="67" r="43" stroke-width="1.75"/><g fill="var(--wash)" stroke-width="2.6">' +
      [0, 90, 180, 270]
        .map(
          (a) => '<path transform="rotate(' + a + ' 92 67)" d="M88 61c-11-18 2-36 17-28 16 9-7 13-7 30z"/>',
        )
        .join('') +
      '</g><circle cx="92" cy="67" r="9" fill="#fff"/><circle cx="92" cy="67" r="3" fill="currentColor" stroke="none"/><g stroke-width="2"><path d="M150 49h17q13 0 10-10c-1-4-8-4-9 0M150 65h35m-35 16h17q13 0 10 10c-1 4-8 4-9 0M5 67h26l-6-6m6 6-6 6M16 49h15m-15 36h15"/></g>',
  };
  return (
    '<svg class="branchSymbol" viewBox="0 0 192 134" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round">' +
    drawings[branch] +
    '</svg>'
  );
}
