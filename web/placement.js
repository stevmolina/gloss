// The same world coordinates drive touch, drawing and saved layouts. Leave room
// for the largest card even while it is a dot, so zoom never shuffles the map.
export const CW = 216, CH = 144;
const half = n => n.kind === 'passage' ? [CW / 2 + 12, CH / 2 + 12] : [110, 40];
export function bounds(nodes) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const n of nodes) {
    const [w,h] = half(n);
    box[0] = Math.min(box[0], n.x-w); box[1] = Math.min(box[1], n.y-h);
    box[2] = Math.max(box[2], n.x+w); box[3] = Math.max(box[3], n.y+h);
  }
  return Number.isFinite(box[0]) ? box : [0,0,1,1];
}

// Reserve the dropped card first. Place each neighbour at its nearest free
// edge. A spatial grid keeps distant cards out of each collision check.
export function separate(nodes, fixed, view, minHalfWidth=0) {
  const cells = new Map(), cell = v => Math.floor(v / 256);
  const place = n => {
    const [base,h] = half(n), ox = n.x, oy = n.y;
    const w = Math.max(base, Math.min(244,minHalfWidth));
    const queue = [{x:ox, y:oy, cost:0}], visited = new Set();
    while (queue.length) {
      const {x,y} = queue.pop(), id = x+','+y;
      if (visited.has(id)) continue;
      visited.add(id);
      let hit;
      for (let i=cell(x)-2; i<=cell(x)+2 && !hit; i++)
        for (let j=cell(y)-1; j<=cell(y)+1 && !hit; j++)
          hit = cells.get(i+','+j)?.find(b => Math.abs(x-b.x) < w+b.w-.001 && Math.abs(y-b.y) < h+b.h-.001);
      if (!hit) {
        const key = cell(x)+','+cell(y);
        if (!cells.has(key)) cells.set(key,[]);
        cells.get(key).push({x,y,w,h});
        n.x=x; n.y=y;
        return;
      }
      const add = (x,y) => {
        const outside=view && (x-w<view[0] || x+w>view[2] || y-h<view[1] || y+h>view[3]);
        queue.push({x,y,cost:(x-ox)**2+(y-oy)**2+(outside ? 360**2 : 0)});
      };
      // Bound the search even for a damaged layout with many identical pins.
      if (visited.size > 24) { queue.length=0; add(Math.max(...nodes.map(other=>other.x))+256,y); continue; }
      for (const sign of [-1,1]) {
        add(hit.x+sign*(hit.w+w),y);
        add(x,hit.y+sign*(hit.h+h));
      }
      queue.sort((a,b) => b.cost-a.cost);
    }
  };
  if (fixed) place(fixed);
  for (const n of nodes) if (n !== fixed) place(n);
}
