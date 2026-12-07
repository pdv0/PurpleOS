// Picture cropper: zoom (slider or mouse wheel) and drag the picture inside the frame.
// Returns the chosen area in the picture's own pixels; the main process does the actual crop.
// image-orientation: none keeps the preview identical to what the main process reads.

/**
 * @param {object} o
 * @param {{url:string,width:number,height:number,aspect:number,kind:string}} o.pick
 * @param {(html:string)=>HTMLElement} o.modal
 * @param {()=>void} o.closeLayer
 * @param {string} o.title
 * @param {string} [o.extraHtml]  extra fields under the frame (post caption)
 * @param {(root:HTMLElement)=>void} [o.onMount]
 * @param {(root:HTMLElement)=>object|false} [o.collect]  read extra fields; false keeps the dialog open
 * @returns {Promise<null|{crop:{x:number,y:number,width:number,height:number}, extra:object}>}
 */
export function openCropper({ pick, modal, closeLayer, title, labels, extraHtml = '', onMount, collect }) {
  const L = { zoom: 'Zoom', hint: 'Drag the picture to move it', cancel: 'Cancel', ok: 'Save', ...labels };
  const frameW = pick.aspect >= 2 ? 600 : pick.aspect > 1 ? 480 : 380;
  const frameH = Math.round(frameW / pick.aspect);
  return new Promise((resolve) => {
    const s = modal(`<div class="crop-dlg">
      <h2>${title}</h2>
      <div class="crop-frame ${pick.kind}" style="width:${frameW}px;height:${frameH}px">
        <img class="crop-img" src="${pick.url}" alt="" draggable="false">
        ${pick.kind === 'avatar' ? '<div class="crop-mask round"></div>' : '<div class="crop-mask"></div>'}
      </div>
      <div class="crop-zoom"><span>${L.zoom}</span><input type="range" min="1" max="5" step="0.01" value="1" id="cropZoom"></div>
      <div class="crop-hint">${L.hint}</div>
      ${extraHtml}
      <div class="foot"><button class="btn ghost" data-crop="0">${L.cancel}</button><button class="btn primary" data-crop="1">${L.ok}</button></div>
    </div>`);
    s.querySelector('.modal').classList.add('wide');
    const frame = s.querySelector('.crop-frame');
    const img = s.querySelector('.crop-img');
    const slider = s.querySelector('#cropZoom');
    const cover = Math.max(frameW / pick.width, frameH / pick.height);
    const st = { zoom: 1, x: 0, y: 0 }; // x/y: picture's top-left corner inside the frame (<= 0)
    const k = () => cover * st.zoom;
    const clamp = () => {
      const w = pick.width * k(); const h = pick.height * k();
      st.x = Math.min(0, Math.max(frameW - w, st.x));
      st.y = Math.min(0, Math.max(frameH - h, st.y));
    };
    const paint = () => {
      clamp();
      img.style.width = `${pick.width * k()}px`;
      img.style.height = `${pick.height * k()}px`;
      img.style.transform = `translate(${st.x}px, ${st.y}px)`;
    };
    // start centred
    st.x = (frameW - pick.width * cover) / 2; st.y = (frameH - pick.height * cover) / 2;
    paint();

    const zoomAt = (z, cx = frameW / 2, cy = frameH / 2) => {
      z = Math.min(5, Math.max(1, z));
      const before = k();
      const px = (cx - st.x) / before; const py = (cy - st.y) / before; // picture point under the cursor
      st.zoom = z;
      st.x = cx - px * k(); st.y = cy - py * k();
      slider.value = String(z);
      paint();
    };
    slider.oninput = () => zoomAt(Number(slider.value));
    frame.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = frame.getBoundingClientRect();
      zoomAt(st.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    let drag = null;
    frame.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y }; frame.setPointerCapture(e.pointerId); frame.classList.add('dragging'); });
    frame.addEventListener('pointermove', (e) => { if (!drag) return; st.x = drag.sx + e.clientX - drag.x; st.y = drag.sy + e.clientY - drag.y; paint(); });
    const end = () => { drag = null; frame.classList.remove('dragging'); };
    frame.addEventListener('pointerup', end);
    frame.addEventListener('pointercancel', end);

    if (onMount) onMount(s);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-crop]');
      if (!b) return;
      if (b.dataset.crop !== '1') { closeLayer(); resolve(null); return; }
      const extra = collect ? collect(s) : {};
      if (extra === false) return;
      const kk = k();
      const crop = { x: -st.x / kk, y: -st.y / kk, width: frameW / kk, height: frameH / kk };
      closeLayer();
      resolve({ crop, extra });
    });
  });
}
