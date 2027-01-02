// Someone who has read here before, or opened Gloss from the home screen, goes straight to the books. The reader keeps its settings in localStorage, so anything there means a reader.
try { if (navigator.standalone || matchMedia('(display-mode: standalone)').matches || localStorage.length) location.replace('/?read'); } catch {}
