const state = {
    activeTab: 'home',
    theme: 'dark',
    user: 'Jane Doe',
    editor: { eq: 'sin(x)', type: 'line', tool: 'pan' },
    view: { x: 0, y: 0, zoom: 60 },
    library: [], 
    drafts: [{ id: 1, title: 'Tangent Curve', eq: 'tan(x)', date: 'Just now' }],
    history: [], 
    redoStack: [],
    points: [],
    drawings: [],
    gestures: { evCache: [], prevDiff: -1 }
};

const $ = (id) => document.getElementById(id);

// --- Core Logic ---
function showToast(msg) {
    const t = $('toast');
    t.innerText = msg;
    t.style.opacity = '1'; t.style.transform = 'translate(-50%, 0)';
    setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translate(-50%, -20px)'; }, 2000);
}

function navigate(tab) {
    state.activeTab = tab;
    render();
    if (tab === 'create') setTimeout(initCanvas, 50);
}

function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.body.className = `theme-${state.theme} h-screen overflow-hidden antialiased`;
    render();
}

function saveHistory() {
    state.history.push({
        drawings: JSON.parse(JSON.stringify(state.drawings)),
        points: JSON.parse(JSON.stringify(state.points))
    });
    if (state.history.length > 30) state.history.shift();
    state.redoStack = []; 
}

function undo() {
    if (state.history.length === 0) return;
    state.redoStack.push({
        drawings: JSON.parse(JSON.stringify(state.drawings)),
        points: JSON.parse(JSON.stringify(state.points))
    });
    const prev = state.history.pop();
    state.drawings = prev.drawings;
    state.points = prev.points;
}

function redo() {
    if (state.redoStack.length === 0) return;
    state.history.push({
        drawings: JSON.parse(JSON.stringify(state.drawings)),
        points: JSON.parse(JSON.stringify(state.points))
    });
    const next = state.redoStack.pop();
    state.drawings = next.drawings;
    state.points = next.points;
}

function parseMath(expr, x) {
    try {
        let clean = expr.toLowerCase().replace(/(\d)(x)/g, "$1*$2")
            .replace(/pi/g, 'Math.PI').replace(/sin|cos|tan|log|exp|sqrt|abs/g, m => `Math.${m}`)
            .replace(/\^/g, '**');
        return new Function('x', `return ${clean}`)(x);
    } catch { return null; }
}

// --- Screens Templates ---
const Screens = {
    home: () => `
        <div class="p-8 pt-20 animate-page h-full overflow-y-auto pb-32 no-scrollbar">
            <div class="flex items-center justify-between mb-10">
                <div>
                    <h1 class="text-4xl font-black tracking-tighter italic">GRAPHIFY.</h1>
                    <p class="text-[var(--sec)] font-bold text-sm">Welcome back, ${state.user.split(' ')[0]}</p>
                </div>
                <div class="w-14 h-14 glass border-blue-500/30 rounded-2xl flex items-center justify-center text-blue-500 text-2xl font-black">${state.user.charAt(0)}</div>
            </div>
            <div class="glass p-6 rounded-[2.5rem] mb-10 border-blue-500/10">
                <p class="text-xs font-black text-blue-500 uppercase tracking-widest mb-2">Total Progress</p>
                <div class="flex items-end gap-2"><span class="text-5xl font-black">${state.library.length}</span><span class="text-[var(--sec)] font-bold mb-2">Saved Graphs</span></div>
            </div>
            <h2 class="font-bold text-lg mb-4 px-2">Recent Drafts</h2>
            <div class="flex gap-4 overflow-x-auto no-scrollbar">
                ${state.drafts.map(d => `<div onclick="loadGraph('${d.eq}')" class="min-w-[160px] p-5 glass rounded-[2.5rem] active:scale-95 transition-all"><div class="w-10 h-10 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center mb-4"><i data-lucide="edit-2" size="18"></i></div><p class="font-bold text-sm truncate">${d.title}</p><p class="text-[10px] text-[var(--sec)] font-mono mt-1">${d.eq}</p></div>`).join('')}
            </div>
        </div>
    `,
    explore: () => `
        <div class="p-8 pt-20 animate-page h-full overflow-y-auto pb-32 no-scrollbar">
            <h2 class="text-3xl font-black mb-8">Discover</h2>
            <div class="grid grid-cols-2 gap-4">
                ${[{n:'Calculus',e:'x^2',i:'activity',c:'text-blue-500'},{n:'Trig',e:'sin(x)*2',i:'move',c:'text-purple-500'},{n:'Physics',e:'abs(sin(x)/x)',i:'zap',c:'text-yellow-500'},{n:'Geometry',e:'sqrt(16-x^2)',i:'box',c:'text-green-500'}].map(cat => `
                    <div onclick="loadGraph('${cat.e}')" class="p-6 glass rounded-[2.5rem] flex flex-col gap-4 active:scale-95 transition-all cursor-pointer">
                        <div class="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center ${cat.c}"><i data-lucide="${cat.i}"></i></div>
                        <span class="font-bold text-sm text-[var(--text)]">${cat.n}</span>
                    </div>
                `).join('')}
            </div>
        </div>
    `,
    create: () => `
        <div class="h-full w-full relative animate-page">
            <canvas id="canvas"></canvas>
            <div class="absolute top-6 w-full px-6 flex justify-between items-center z-20">
                <button onclick="navigate('home')" class="w-12 h-12 glass rounded-full flex items-center justify-center"><i data-lucide="x"></i></button>
                <div class="flex gap-2">
                    <button onclick="undo()" class="w-12 h-12 glass rounded-full flex items-center justify-center active:bg-blue-500/20"><i data-lucide="undo-2"></i></button>
                    <button onclick="saveToLib()" class="bg-blue-600 px-6 h-12 rounded-full font-bold text-white shadow-xl shadow-blue-600/30">Save</button>
                </div>
            </div>
            <div class="absolute bottom-[110px] w-full px-6 space-y-4">
                <div class="glass-strong p-5 rounded-[2.5rem] flex items-center shadow-2xl border-blue-500/20 border-2">
                    <span class="text-blue-500 font-mono font-bold text-xl mr-3">f(x)=</span>
                    <input id="math-input" value="${state.editor.eq}" class="bg-transparent flex-1 outline-none font-mono text-xl" oninput="state.editor.eq = this.value">
                </div>
                <div class="glass-strong p-2 rounded-[2rem] flex justify-between items-center px-3">
                    <div class="flex gap-1">
                        <button onclick="setMode('line')" class="w-11 h-11 flex items-center justify-center rounded-2xl ${state.editor.type==='line'?'bg-blue-600 text-white shadow-md':'text-[var(--sec)]'}"><i data-lucide="line-chart" size="20"></i></button>
                        <button onclick="setMode('bar')" class="w-11 h-11 flex items-center justify-center rounded-2xl ${state.editor.type==='bar'?'bg-blue-600 text-white shadow-md':'text-[var(--sec)]'}"><i data-lucide="bar-chart-3" size="20"></i></button>
                    </div>
                    <div class="flex gap-1">
                        <button onclick="setTool('point')" class="w-11 h-11 rounded-2xl flex items-center justify-center ${state.editor.tool==='point'?'text-blue-500 bg-blue-500/10':'text-[var(--sec)]'}"><i data-lucide="map-pin" size="20"></i></button>
                        <button onclick="setTool('draw')" class="w-11 h-11 rounded-2xl flex items-center justify-center ${state.editor.tool==='draw'?'text-green-500 bg-green-500/10':'text-[var(--sec)]'}"><i data-lucide="pen-tool" size="20"></i></button>
                        <button onclick="setTool('pan')" class="w-11 h-11 rounded-2xl flex items-center justify-center ${state.editor.tool==='pan'?'text-purple-500 bg-purple-500/10':'text-[var(--sec)]'}"><i data-lucide="move" size="20"></i></button>
                    </div>
                </div>
            </div>
        </div>
    `,
    library: () => `
        <div class="p-8 pt-20 animate-page h-full overflow-y-auto pb-32 no-scrollbar">
            <h2 class="text-3xl font-black mb-8">Library</h2>
            ${state.library.length === 0 ? `<div class="flex flex-col items-center justify-center h-64 opacity-30"><i data-lucide="folder" size="64" class="mb-4"></i><p class="font-bold">No graphs saved yet.</p></div>` : `
                <div class="space-y-4">${state.library.map((item, idx) => `<div class="glass p-6 rounded-[2.5rem] flex items-center justify-between group"><div onclick="loadGraph('${item.eq}')" class="cursor-pointer"><p class="font-bold text-sm">Save #${state.library.length - idx}</p><p class="text-xs text-blue-500 font-mono mt-1">${item.eq}</p></div><button onclick="deleteSave(${idx})" class="w-10 h-10 text-red-500 rounded-full hover:bg-red-500/10 transition-all flex items-center justify-center"><i data-lucide="trash-2" size="18"></i></button></div>`).join('')}</div>
            `}
        </div>
    `,
    profile: () => `
        <div class="p-8 pt-20 animate-page h-full overflow-y-auto pb-32 no-scrollbar">
            <h2 class="text-3xl font-black mb-10">Profile</h2>
            <div class="glass p-10 rounded-[3rem] flex flex-col items-center mb-8 border-blue-500/10">
                <div id="pfp-main" class="w-24 h-24 bg-gradient-to-tr from-blue-600 to-indigo-600 rounded-[2rem] flex items-center justify-center text-white text-4xl font-black mb-6 shadow-2xl shadow-blue-600/30">${state.user.charAt(0).toUpperCase()}</div>
                <input type="text" value="${state.user}" oninput="state.user = this.value; $('pfp-main').innerText = this.value.charAt(0).toUpperCase();" class="bg-black/5 dark:bg-white/5 p-4 rounded-2xl w-full text-center font-bold outline-none border border-white/5 focus:border-blue-500/50" placeholder="Display Name">
            </div>
            <div class="space-y-4">
                <div onclick="toggleTheme()" class="glass p-6 rounded-[2rem] flex justify-between items-center cursor-pointer active:scale-95 transition-all"><div class="flex items-center gap-3"><i data-lucide="${state.theme==='dark'?'sun':'moon'}"></i> <span class="font-bold">Theme</span></div><span class="text-xs font-black opacity-50 uppercase">${state.theme}</span></div>
                <div onclick="state.library=[]; state.drawings=[]; render(); showToast('App Reset')" class="glass p-6 rounded-[2rem] flex items-center gap-3 text-red-500 font-bold cursor-pointer active:scale-95 transition-all"><i data-lucide="refresh-ccw" size="20"></i> Clear All Data</div>
            </div>
        </div>
    `
};

// --- Canvas System ---
function initCanvas() {
    const canvas = $('canvas'); if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let isDown = false;
    let tempStroke = [];

    const loop = () => {
        if (state.activeTab !== 'create') return;
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        const cx = canvas.width/2 + state.view.x, cy = canvas.height/2 + state.view.y, z = state.view.zoom;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Grid
        ctx.strokeStyle = state.theme==='dark'?'rgba(255,255,255,0.04)':'rgba(0,0,0,0.06)';
        ctx.beginPath();
        for(let x=cx%z; x<canvas.width; x+=z){ ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); }
        for(let y=cy%z; y<canvas.height; y+=z){ ctx.moveTo(0,y); ctx.lineTo(canvas.width,y); }
        ctx.stroke();

        // Main Plot
        ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 4; ctx.beginPath();
        let f = true;
        for(let px=0; px<canvas.width; px+=(state.editor.type==='bar'?18:2)){
            const mx = (px-cx)/z, my = parseMath(state.editor.eq, mx);
            if(my === null) { f=true; continue; }
            const py = cy - (my*z);
            if(state.editor.type==='line') { if(f){ ctx.moveTo(px, py); f=false; } else ctx.lineTo(px, py); }
            else { ctx.fillStyle = 'rgba(59,130,246,0.3)'; ctx.fillRect(px-8, cy, 16, -my*z); }
        }
        ctx.stroke();

        // Points
        state.points.forEach(p => {
            ctx.fillStyle = '#ef4444'; ctx.beginPath();
            ctx.arc(cx + p.x*z, cy - p.y*z, 6, 0, Math.PI*2); ctx.fill();
        });

        // Drawings
        ctx.strokeStyle = '#10b981'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        [...state.drawings, tempStroke].forEach(s => {
            if (s.length < 1) return;
            ctx.beginPath();
            s.forEach((p, i) => {
                const sx = cx + p.x*z, sy = cy - p.y*z;
                if(i===0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            });
            ctx.stroke();
        });

        requestAnimationFrame(loop);
    };

    canvas.onpointerdown = (e) => {
        state.gestures.evCache.push(e);
        isDown = true;
        const cx = canvas.width/2 + state.view.x, cy = canvas.height/2 + state.view.y, z = state.view.zoom;
        const mx = (e.clientX - cx) / z;
        const my = (cy - e.clientY) / z;

        if(state.gestures.evCache.length === 1) {
            if(state.editor.tool === 'point') { saveHistory(); state.points.push({x: mx, y: my}); }
            if(state.editor.tool === 'draw') { saveHistory(); tempStroke = [{x: mx, y: my}]; }
        }
    };

    canvas.onpointermove = (e) => {
        const idx = state.gestures.evCache.findIndex(ev => ev.pointerId === e.pointerId);
        state.gestures.evCache[idx] = e;
        const cx = canvas.width/2 + state.view.x, cy = canvas.height/2 + state.view.y, z = state.view.zoom;

        if (state.gestures.evCache.length === 2) {
            // PINCH ZOOM
            const d = Math.hypot(state.gestures.evCache[0].clientX - state.gestures.evCache[1].clientX, state.gestures.evCache[0].clientY - state.gestures.evCache[1].clientY);
            if (state.gestures.prevDiff > 0) state.view.zoom = Math.min(Math.max(state.view.zoom * (d/state.gestures.prevDiff), 10), 500);
            state.gestures.prevDiff = d;
        } else if (isDown) {
            // PANNING
            if (state.editor.tool === 'pan' || state.gestures.evCache.length > 1) {
                state.view.x += e.movementX; state.view.y += e.movementY;
            } 
            // DRAWING
            if (state.editor.tool === 'draw') {
                const mx = (e.clientX - cx) / z;
                const my = (cy - e.clientY) / z;
                tempStroke.push({x: mx, y: my});
            }
        }
    };

    canvas.onpointerup = (e) => {
        const idx = state.gestures.evCache.findIndex(ev => ev.pointerId === e.pointerId);
        state.gestures.evCache.splice(idx, 1);
        if(state.gestures.evCache.length < 2) state.gestures.prevDiff = -1;
        if(tempStroke.length > 0) state.drawings.push(tempStroke);
        isDown = false; tempStroke = [];
    };

    loop();
}

function setTool(t) { state.editor.tool = t; render(); initCanvas(); }
function setMode(m) { state.editor.type = m; render(); initCanvas(); }
function loadGraph(eq) { state.editor.eq = eq; navigate('create'); }
function deleteSave(idx) { state.library.splice(idx, 1); render(); showToast("Deleted"); }
function saveToLib() {
    state.library.unshift({ eq: state.editor.eq, id: Date.now() });
    showToast("Added to Library");
    navigate('library');
}

function render() {
    $('app-mount').innerHTML = Screens[state.activeTab]();
    document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.tab === state.activeTab));
    lucide.createIcons();
}

render();
