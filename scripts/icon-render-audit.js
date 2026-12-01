// Uitgevoerd in dezelfde Chromium-renderer als de werkruimte.
async function auditIconRendering() {
  const resolution = 10;
  const cellsAcross = 8, cellWidth = 596, cellHeight = 382;
  const measure = (genre, size) => {
    const shell = document.createElement('span');
    shell.innerHTML = uiIcon('chevron-up',genre).replace('<svg ', `<svg style="--icon-size:${size}px" `);
    document.body.append(shell);
    const svg = shell.firstElementChild, css = getComputedStyle(svg);
    const styles = { stroke:parseFloat(css.strokeWidth), cap:css.strokeLinecap,
      join:css.strokeLinejoin,miter:css.strokeMiterlimit, height:svg.getBoundingClientRect().height,
      effect:getComputedStyle(svg.querySelector('path')).vectorEffect };
    const halo = svg.querySelector('.gi-h');
    if (halo) styles.halo = parseFloat(getComputedStyle(halo).strokeWidth);
    shell.remove();
    return styles;
  };
  const images = async (svg,width,height) => {
    const url = URL.createObjectURL(new Blob([svg], { type:'image/svg+xml' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = new OffscreenCanvas(width,height);
      const ctx = canvas.getContext('2d',{alpha:true,willReadFrequently:true});
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0,0,width,height).data;
    } finally { URL.revokeObjectURL(url); }
  };
  const shapeCss = '<style>path,circle,ellipse,rect,line,polyline,polygon{vector-effect:non-scaling-stroke}.gi-h *{fill:none}</style>';
  const wrap = (width,height,content,css=shapeCss) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${css}${content}</svg>`;
  const pen = ({stroke,cap,join,miter}) =>
    `fill="none" stroke="currentColor" stroke-width="${stroke*resolution}" stroke-linecap="${cap}" stroke-linejoin="${join}" stroke-miterlimit="${miter}"`;

  async function checkAtlas(entries, widths) {
    const rows = Math.ceil(entries.length/cellsAcross);
    const width = cellsAcross*cellWidth, height=rows*cellHeight;
    const boxes = entries.map((entry,index) => {
      const factor = entry.px*resolution/24;
      const cellX = index%cellsAcross*cellWidth,cellY=Math.floor(index/cellsAcross)*cellHeight;
      const w = entry.width*factor,h=entry.px*resolution;
      return {x:Math.floor(cellX+(cellWidth-w)/2),y:Math.floor(cellY+(cellHeight-h)/2),w,h,cellX,cellY,factor};
    });
    const content = entries.map((entry,index) => {
      const box = boxes[index], style = widths[entry.px];
      const drawing = style.halo ? entry.inner.replace('class="gi-h"', `class="gi-h" stroke-width="${style.halo*resolution}"`) : entry.inner;
      return `<g ${pen(style)} transform="translate(${box.x} ${box.y}) scale(${box.factor})">${drawing}</g>`;
    }).join('');
    const raster = await images(wrap(width,height,content),width,height);
    return boxes.flatMap(({x,y,w,h,cellX,cellY},index) => {
      let out=0,inside=0;
      for (let py=cellY;py<cellY+cellHeight;py++) {
        for(let px=cellX;px<cellX+cellWidth;px++) {
          if(raster[(py*width+px)*4+3]<=40)continue;
          if(px+.5>=x&&px+.5<x+w&&py+.5>=y&&py+.5<y+h)inside++;
          else out++;
        }
      }
      return out||!inside ? [{ name:entries[index].name, px:entries[index].px, out, inside }] : [];
    });
  }

  const strokeMeasurements = [], clipping = [];
  let rasterizedSizes=0;
  for (const genre of ICON_GENRES) {
    const widths = Object.fromEntries([16,20,24,32].map(px=>[px,measure(genre,px)]));
    for (const [px,style] of Object.entries(widths)) {
      // Fractionele pixeldekking uit rasterlijnen, op 10×, door het midden van de lijn.
      const svg = wrap(100,100,`<g ${pen(style)}><path d="M20 50h60"/></g>`);
      const rgba = await images(svg,100,100);
      const thickness = Array.from({length:100},(_,row)=>rgba[(row*100+50)*4+3]/255).reduce((a,b)=>a+b)/resolution;
      strokeMeasurements.push({genre,px:Number(px),thickness,...style});
    }
    const index = iconSet(genre);
    const entries = UI_ICON_NAMES.flatMap(name=>[16,20,24,32]
      .filter(px=>px>=iconMinSize(name)).map(px=>({name,px,...index[name]})));
    rasterizedSizes+=entries.length;
    for (let offset=0;offset<entries.length;offset+=48) {
      const problems = await checkAtlas(entries.slice(offset,offset+48),widths);
      clipping.push(...problems.map(row=>({genre,...row})));
    }
  }
  return { icons:ICON_GENRES.length*UI_ICON_NAMES.length, rasterizedSizes, clipping, strokeMeasurements };
}
