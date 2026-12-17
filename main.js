import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { drawPosterLogo, loadPosterFonts } from './posterLogo.js';

// HTML elements
const $ = (id) => document.getElementById(id);
const popup = $('popup');
const loading = $('loading');
const progressBar = $('progress-bar');
const progressLabel = $('progress-label');
const welcome = $('welcome');
const hobbiesPopup = $('hobbies-popup');
const matPopup = $('mat-popup');
const storyPopup = $('story-popup');
const projectPopup = $('project-popup');
const quickNav = $('quick-nav');
const floatText = $('float-text');
const floatTextContent = $('float-text-content');
let floatTextTimeout = null;

const allPopups = [welcome, popup, hobbiesPopup, matPopup, storyPopup, projectPopup];
const isOpen = (p) => !p.classList.contains('hidden');
const anyPopupOpen = () => allPopups.some(isOpen);

// ---------- Popups ----------
let focusBeforePopup = null;
let introPulseDone = false;

function openPopup(el) {
    closeAllPopups({ restoreFocus: false });
    if (!focusBeforePopup) focusBeforePopup = document.activeElement;
    el.classList.remove('hidden');
    clearHover();
    el.querySelector('.popup-close')?.focus({ preventScroll: true });
}

function closeAllPopups({ restoreFocus = true } = {}) {
    const welcomeWasOpen = isOpen(welcome);
    allPopups.forEach(p => p.classList.add('hidden'));
    resetTyping();
    if (restoreFocus) {
        if (focusBeforePopup && document.contains(focusBeforePopup)) focusBeforePopup.focus?.({ preventScroll: true });
        focusBeforePopup = null;
    }
    if (welcomeWasOpen && !introPulseDone) {
        introPulseDone = true;
        pulseKeyObjects();
        revealPosterLogo();
        revealBike();
    }
}

function openPortfolio(sectionId) {
    openPopup(popup);
    if (sectionId) {
        scrollToSection(sectionId, 'auto');
    } else {
        monitorContent.scrollTop = 0;
        startTyping();
    }
}

function scrollToSection(sectionId, behavior = 'smooth') {
    resetTyping();
    const tab = tabButtons.find(btn => btn.dataset.section === sectionId);
    if (tab) {
        spyLockedUntil = performance.now() + 1200;
        setActiveTab(tab);
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior, block: 'start' });
}

// Called from index.html once the logo animation finishes
window.showWelcome = () => {
    openPopup(welcome);
    quickNav.classList.remove('hidden');
};

// Close buttons, backdrop clicks and Escape
allPopups.forEach(overlay => {
    overlay.querySelector('.popup-close').addEventListener('click', () => closeAllPopups());
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeAllPopups();
    });
});
$('welcome-go').addEventListener('click', () => closeAllPopups());
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && anyPopupOpen()) closeAllPopups();
});

$('story-yes').addEventListener('click', () => {
    window.open('https://lifechoices.co.za/jordan-hess/', '_blank', 'noopener');
    closeAllPopups();
});
$('story-no').addEventListener('click', () => closeAllPopups());

// A whiteboard poster's project card: a copy of that project's card from the Projects section
function openProjectCard(title) {
    const card = [...popup.querySelectorAll('#projects .project-card')]
        .find(c => c.querySelector('h3')?.textContent.trim() === title);
    if (!card) return openPortfolio('projects');
    const copy = card.cloneNode(true);
    copy.querySelector('h3').id = 'project-popup-title';
    copy.querySelectorAll('img').forEach(img => img.removeAttribute('loading'));
    $('project-popup-card').replaceChildren(copy);
    openPopup(projectPopup);
    projectPopup.querySelector('.pinned-body').scrollTop = 0;
}
$('project-popup-all').addEventListener('click', () => openPortfolio('projects'));

// Section tabs inside the monitor, with the current section highlighted
const monitorContent = popup.querySelector('.monitor-content');
const tabButtons = [...popup.querySelectorAll('.popup-tabs button')];
tabButtons.forEach(btn => {
    btn.addEventListener('click', () => scrollToSection(btn.dataset.section));
});

// While a tab-triggered scroll is running, keep that tab highlighted instead of
// flicking through every section the scroll passes.
let spyLockedUntil = 0;
function setActiveTab(current) {
    tabButtons.forEach(btn => {
        btn.classList.toggle('is-active', btn === current);
        if (btn === current) btn.setAttribute('aria-current', 'true');
        else btn.removeAttribute('aria-current');
    });
    const strip = current.parentElement;
    const left = current.offsetLeft; // .popup-tabs is position: relative
    if (left < strip.scrollLeft || left + current.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = left - 12;
    }
}

function updateActiveTab() {
    if (performance.now() < spyLockedUntil) return;
    const top = monitorContent.scrollTop + 90;
    const atBottom = monitorContent.scrollTop + monitorContent.clientHeight >= monitorContent.scrollHeight - 4;
    let current = tabButtons[0];
    for (const btn of tabButtons) {
        const section = document.getElementById(btn.dataset.section);
        if (section.offsetTop <= top) current = btn;
    }
    if (atBottom) current = tabButtons[tabButtons.length - 1];
    if (!current.classList.contains('is-active')) setActiveTab(current);
}
monitorContent.addEventListener('scroll', updateActiveTab, { passive: true });
monitorContent.addEventListener('scrollend', () => { spyLockedUntil = 0; });
updateActiveTab();

// Hotbar (outside the 3D scene). Number keys 1-4 work like a game hotbar.
const hotbarSlots = [...quickNav.querySelectorAll('.slot')];
quickNav.querySelectorAll('button[data-section]').forEach(btn => {
    btn.addEventListener('click', () => openPortfolio(btn.dataset.section));
});
window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || anyPopupOpen() || quickNav.classList.contains('hidden')) return;
    const slot = hotbarSlots[Number(e.key) - 1];
    if (!slot) return;
    slot.classList.add('is-pressed');
    setTimeout(() => slot.classList.remove('is-pressed'), 150);
    slot.click();
});

// ---------- Typing animation (cascades through all portfolio sections) ----------
const sectionData = Array.from(document.querySelectorAll('#popup .portfolio-section')).map(section => ({
    h2: section.querySelector('h2'),
    text: section.querySelector('h2').textContent.trim(),
    content: section.querySelector('h2').nextElementSibling
}));
let typingTimeouts = [];

function clearAllTypingTimeouts() {
    typingTimeouts.forEach(clearTimeout);
    typingTimeouts = [];
}

function startTyping() {
    clearAllTypingTimeouts();
    sectionData.forEach(({ h2, content }) => {
        h2.textContent = '';
        h2.classList.add('typing-h2');
        if (content) { content.style.transition = 'none'; content.style.opacity = '0'; }
    });

    const CHAR_MS = 30;
    let time = 0;

    sectionData.forEach(({ h2, text, content }) => {
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            typingTimeouts.push(setTimeout(() => { h2.textContent += ch; }, time + i * CHAR_MS));
        }
        const headingDone = time + text.length * CHAR_MS;
        typingTimeouts.push(setTimeout(() => h2.classList.remove('typing-h2'), headingDone));
        if (content) {
            typingTimeouts.push(setTimeout(() => {
                content.style.transition = 'opacity 200ms ease';
                content.style.opacity = '1';
            }, headingDone + 50));
        }
        time = headingDone + 350;
    });
}

function resetTyping() {
    clearAllTypingTimeouts();
    sectionData.forEach(({ h2, text, content }) => {
        h2.textContent = text;
        h2.classList.remove('typing-h2');
        if (content) { content.style.opacity = '1'; content.style.transition = 'none'; }
    });
}

// ---------- Three.js setup ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xFFFFFF);
const canvas = $('portfolio-canvas');
const sizes = { width: window.innerWidth, height: window.innerHeight };

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap is deprecated; three.js already fell back to this
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

const raycaster = new THREE.Raycaster();
const pointerVec = new THREE.Vector2();
let lastRaycastTime = 0;

// ---------- Interactive objects ----------
const intersectObjects = [];
const intersectObjectsNames = [
    "Portfolio",
    // Links
    "Github",
    "TwitterX",
    // Jump
    "Backpack",
    "Book",
    "Cactus",
    "Can1",
    "Can2",
    "Can3",
    "Mat",
    "Mug",
    "Pokeball",
    "Rubix Cube",
    "Skateboard",
    // Spin
    "Chair"
];
const KEY_OBJECTS = ["Portfolio", "Skateboard", "Book", "Mat"];
const GLOW_COLOR = new THREE.Color(0xF43535);
const HOVER_INTENSITY = 0.35;

// Walk up from a hit mesh to the interactive object it belongs to
function findInteractive(obj) {
    while (obj) {
        if (obj.userData.interactive) return obj;
        obj = obj.parent;
    }
    return null;
}

function setGlow(group, intensity) {
    group.userData.glowMaterials?.forEach(mat => {
        if (intensity > 0) {
            mat.emissive.copy(GLOW_COLOR);
            mat.emissiveIntensity = intensity;
        } else {
            mat.emissive.copy(mat.userData.baseEmissive);
            mat.emissiveIntensity = mat.userData.baseEmissiveIntensity;
        }
    });
}

// Glow from the intro pulse, so hover doesn't fight with it
const pulseLevels = new Map();
let hovered = null;

function setHover(group) {
    if (group === hovered) return;
    if (hovered) setGlow(hovered, pulseLevels.get(hovered) ?? 0);
    hovered = group;
    if (hovered) setGlow(hovered, HOVER_INTENSITY);
    canvas.style.cursor = hovered ? 'pointer' : 'default';
}
function clearHover() { setHover(null); }

function pulseKeyObjects() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    intersectObjects
        .filter(o => KEY_OBJECTS.includes(o.name))
        .forEach(group => {
            const level = { v: 0 };
            gsap.to(level, {
                v: 0.55,
                duration: 0.65,
                repeat: 5,
                yoyo: true,
                ease: 'sine.inOut',
                onUpdate: () => {
                    pulseLevels.set(group, level.v);
                    if (group !== hovered) setGlow(group, level.v);
                },
                onComplete: () => {
                    pulseLevels.delete(group);
                    if (group !== hovered) setGlow(group, 0);
                }
            });
        });
}

// ---------- Load model ----------
let shownProgress = 0;
function setProgress(pct) {
    pct = shownProgress = Math.max(shownProgress, pct); // never move backwards when a file's real size arrives
    progressBar.style.width = `${pct}%`;
    progressLabel.textContent = `${Math.round(pct)}%`;
}

// Give an interactive object its own materials so glow doesn't leak onto shared ones
// (Nested interactive objects, like the posters on the whiteboard, keep their own glow.)
function prepareGlow(group) {
    const glowMaterials = [];
    const visit = (mesh) => {
        if (mesh !== group && mesh.userData.interactive) return;
        mesh.children.forEach(visit);
        if (!mesh.isMesh) return;
        const clone = (m) => {
            const c = m.clone();
            if (c.emissive) {
                c.userData.baseEmissive = c.emissive.clone();
                c.userData.baseEmissiveIntensity = c.emissiveIntensity;
                glowMaterials.push(c);
            }
            return c;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(clone) : clone(mesh.material);
    };
    visit(group);
    group.userData.glowMaterials = glowMaterials;
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder); // lets meshopt-compressed GLBs (gltf-transform optimize) load

// Bike (2008 BMW S1000RR): parked outside the room on the ground, beside the open left edge.
// The room's black base ends at z ≈ 4.0 and the ground outside is at y = 0.
const BIKE = {
    url: "/bike.glb",
    length: 5.5,                          // nose-to-tail size in room units
    position: new THREE.Vector3(0.5, 0, 5.9), // x (+ = toward the front), ground height, z (+ = further left/out)
    rotationY: Math.PI / 2,               // long axis runs front-to-back, parallel to the room's edge
    wheelRadius: 0.15,                    // rear wheel radius as a fraction of length (wheelie pivots on its axle)
    wheelieAngle: 0.5,                    // how far the front lifts, in radians (~29°)
    slideFrom: 3,                         // reveal: rolls forward this far into its spot while fading in
};
const bikeReveal = { bike: null, materials: [], ready: false, pending: false };

// Prepares the bike while the loading screen is up. Its download starts with the room's (see startDownloads).
async function loadBike(download) {
    const bikeGlb = await download;
    if (!bikeGlb) return;
    const model = bikeGlb.scene;

    // The export ships with a rear paddock stand: drop it so it doesn't skew the sizing or lift off during a wheelie
    model.children.filter(c => c.name.toLowerCase().startsWith("bikestand")).forEach(c => model.remove(c));

    // Blender export points the nose down +X; turn it to +Z, which the pivot/wheelie code below expects
    model.rotation.y = -Math.PI / 2;
    model.updateMatrixWorld(true);

    // Size it by its longest horizontal side
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.setScalar(BIKE.length / Math.max(size.x, size.z));

    // Centre it on x/z and put its wheels at y = 0, so the wrapper's position is its floor contact point
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));

    model.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
    });

    // Pivot at the rear axle (the model's -z end; the front wheel is at +z) so a wheelie
    // rotates the bike around its back wheel while the tyre stays on the ground
    const r = BIKE.wheelRadius * BIKE.length;
    const pivot = new THREE.Group();
    pivot.position.set(0, r, -BIKE.length / 2 + r);
    model.position.sub(pivot.position);
    pivot.add(model);

    // Wrap it so clicks act on a single named object (no prepareGlow: the bike doesn't glow on hover)
    const bike = new THREE.Group();
    bike.name = "Bike";
    bike.userData.pivot = pivot;
    bike.add(pivot);
    bike.position.copy(BIKE.position);
    bike.rotation.y = BIKE.rotationY;
    bike.userData.interactive = true;

    // Do the expensive GPU work before it's shown, spread out so it doesn't stall a frame:
    // compile its shaders in both the opaque and the transparent (fading) variants, then
    // upload its textures a few per frame. It stays visible while compiling because
    // three.js skips hidden objects; it isn't in the scene yet, so nothing is drawn.
    const materials = new Set();
    bike.traverse(o => o.isMesh && [].concat(o.material).forEach(m => materials.add(m)));
    bikeReveal.materials = [...materials].map(m => ({ m, transparent: m.transparent, opacity: m.opacity }));
    try {
        await renderer.compileAsync(bike, camera, scene);
        materials.forEach(m => { m.transparent = true; });
        await renderer.compileAsync(bike, camera, scene);
        bikeReveal.materials.forEach(({ m, transparent }) => { m.transparent = transparent; });
    } catch (e) { /* compileAsync is only an optimisation */ }
    bike.visible = false; // until the welcome closes (revealBike)
    const textures = new Set();
    materials.forEach(m => Object.values(m).forEach(v => v?.isTexture && textures.add(v)));
    const queue = [...textures];
    while (queue.length) {
        queue.splice(0, 4).forEach(t => renderer.initTexture(t));
        await new Promise(requestAnimationFrame);
    }

    scene.add(bike);
    bikeReveal.bike = bike;
    bikeReveal.ready = true;
    if (bikeReveal.pending) revealBike();
}

// Fade the bike in while it rolls forward into its spot. Waits for the welcome popup to close
// (like the poster logo) so the entrance isn't hidden behind it.
function revealBike() {
    if (!bikeReveal.ready) { bikeReveal.pending = true; return; }
    const { bike, materials } = bikeReveal;
    if (bike.visible) return;
    bikeReveal.pending = false;
    bike.visible = true;
    intersectObjects.push(bike);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const fade = { v: 0 };
    const apply = () => materials.forEach(({ m, opacity }) => { m.opacity = opacity * fade.v; });
    materials.forEach(({ m }) => { m.transparent = true; });
    apply();
    gsap.to(fade, {
        v: 1, duration: 0.9, ease: 'power1.out', onUpdate: apply,
        onComplete: () => materials.forEach(({ m, transparent, opacity }) => { m.transparent = transparent; m.opacity = opacity; })
    });
    gsap.from(bike.position, { x: BIKE.position.x - BIKE.slideFrom, duration: 1.4, ease: 'power3.out' });
}

// Rottweiler: on the floor in front of the drawer cabinet, under the green book that sits on top of it.
// The drawer fronts face +x at x ≈ -2.92, the book is centred at z ≈ 1.39, and the floor is at y ≈ 1.34.
const DOG = {
    url: "/low-poly_rottweiler_dog.glb",
    length: 1.8,                                  // nose-to-tail size in room units
    position: new THREE.Vector3(-2.25, 1.34, 1.39), // x (just out from the drawers), floor height, z (under the book)
    rotationY: 0.35,                              // model faces +z; turn the head slightly toward the camera
};

async function loadDog(download) {
    const dogGlb = await download;
    if (!dogGlb) return;
    const model = dogGlb.scene;

    // Size it by its longest horizontal side
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.setScalar(DOG.length / Math.max(size.x, size.z));

    // Centre it on x/z and put its paws at y = 0, so the wrapper's position is its floor contact point
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));

    model.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
    });

    const dog = new THREE.Group();
    dog.name = "Rottweiler";
    dog.add(model);
    dog.position.copy(DOG.position);
    dog.rotation.y = DOG.rotationY;
    scene.add(dog);
}

// Whiteboard: on the side (-x) wall, where the logo poster used to hang.
// The wall face is at x ≈ -4.38 and the wall ends at z ≈ 3.46; the desk hutch stops at z ≈ 0.19
// and the leaning skateboard reaches up to y ≈ 3.70, so the board sits between the hutch and the
// wall's end, above the skateboard.
const WHITEBOARD = {
    url: "/whiteboard.glb",
    width: 3.2,                                    // board width in room units
    position: new THREE.Vector3(-4.37, 3.85, 1.7), // x (against the wall), bottom edge (above the skateboard), z (centre: clear of the wall's end, up to the hutch)
    rotationY: -Math.PI / 2,                       // the board faces -z; turn it to face +x, into the room
};

// Project posters pinned to the whiteboard as a mind map around a "PROJECTS" bubble.
// x / y place each poster's centre on the board, as a fraction of the board's half-width /
// half-height from its centre (+x right, +y up, as seen from the room). tilt is in degrees.
const BOARD_POSTER = {
    url: "/poster_basic__low_poly.glb",
    height: 0.42,   // poster height as a fraction of the board's height
};
const BOARD_PROJECTS = [
    { title: "opsHUB",              image: "/opshub.webp",            tech: "Next.js · TypeScript · PostgreSQL", x: -0.76, y:  0.42, tilt:  3 },
    { title: "Financial Tracker",   image: "/financial-tracker.webp", tech: "Next.js · Supabase · Claude",       x:  0.76, y:  0.42, tilt: -2.5 },
    { title: "Tattoo Booking Site", image: "/tattoo-den.webp",        tech: "HTML · CSS · JavaScript",           x: -0.40, y: -0.44, tilt: -2 },
    { title: "Calculator",          image: "/calculator.webp",        tech: "JavaScript · HTML · CSS",           x:  0.40, y: -0.44, tilt:  2.5 },
];
const BOARD_BUBBLE = { x: 0, y: 0.04, rx: 0.115, ry: 0.2 }; // also fractions of the half-width / half-height

const BOARD_FONTS = {
    title: '"Bowlby One SC", "Arial Black", sans-serif',
    body: '"Jersey 15", "Courier New", monospace',
    script: '"Birthstone", cursive',
};

function loadImage(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => { console.error(`Failed to load ${url}`); resolve(null); };
        img.src = url;
    });
}

async function loadBoardFonts() {
    try {
        await Promise.all([
            document.fonts.load(`64px ${BOARD_FONTS.title}`),
            document.fonts.load(`40px ${BOARD_FONTS.body}`),
            document.fonts.load(`40px ${BOARD_FONTS.script}`),
        ]);
    } catch { /* draw with fallbacks */ }
}

function makeCanvasTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
}

// Draw `text` at the largest size up to maxSize that fits in maxWidth
function fitText(ctx, text, font, maxSize, maxWidth) {
    ctx.font = `${maxSize}px ${font}`;
    const size = Math.min(maxSize, maxSize * maxWidth / ctx.measureText(text).width);
    ctx.font = `${size}px ${font}`;
    return size;
}

// A project's poster artwork: the original paper texture, the screenshot, the title and stack.
// The paper's UVs run sideways in the model (u goes down the poster, v goes across it), so
// the canvas is the transpose of the poster as seen: draw upright, through a swapped-axes transform.
function drawProjectPoster(project, screenshot, paper) {
    const VW = 768, VH = 1024;  // the poster as seen: portrait, matching the paper's 2.36 x 3.17 shape
    const canvas = document.createElement('canvas');
    canvas.width = VH;
    canvas.height = VW;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(0, 1, 1, 0, 0, 0); // (x, y) -> (y, x)

    ctx.fillStyle = '#efece2';
    ctx.fillRect(0, 0, VW, VH);
    if (paper) {
        ctx.globalAlpha = 0.45; // keep a hint of the worn paper, but brighter so the screenshot reads
        ctx.drawImage(paper, 0, 0, VW, VH);
        ctx.globalAlpha = 1;
    }

    // Screenshot, fitted inside a box below the tape
    const box = { x: 56, y: 110, w: VW - 112, h: 520 };
    if (screenshot) {
        const k = Math.min(box.w / screenshot.width, box.h / screenshot.height);
        const w = screenshot.width * k, h = screenshot.height * k;
        const x = box.x + (box.w - w) / 2, y = box.y + (box.h - h) / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        ctx.fillStyle = '#171717';
        ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
        ctx.restore();
        ctx.drawImage(screenshot, x, y, w, h);
    }

    // Title, red underline, stack
    ctx.fillStyle = '#171717';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    fitText(ctx, project.title.toUpperCase(), BOARD_FONTS.title, 76, VW - 110);
    ctx.fillText(project.title.toUpperCase(), VW / 2, 760);
    ctx.fillStyle = '#F43535';
    ctx.fillRect(VW / 2 - 90, 790, 180, 10);
    ctx.fillStyle = '#4b5163';
    fitText(ctx, project.tech, BOARD_FONTS.body, 72, VW - 90);
    ctx.fillText(project.tech, VW / 2, 880);

    const texture = makeCanvasTexture(canvas);
    texture.flipY = false; // glTF UV convention, like the texture it replaces
    return texture;
}

// The marker drawing behind the posters: a "PROJECTS" bubble with a line out to each poster.
// size is the board's writing surface (room units); the canvas maps onto it 1:1.
function drawMindMap(size, posterCentres) {
    const k = 2048 / size.x; // pixels per room unit
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = Math.round(size.y * k);
    const ctx = canvas.getContext('2d');
    const toPx = (x, y) => [(x + size.x / 2) * k, (size.y / 2 - y) * k];

    const bx = BOARD_BUBBLE.x * size.x / 2, by = BOARD_BUBBLE.y * size.y / 2;
    const rx = BOARD_BUBBLE.rx * size.x / 2 * k, ry = BOARD_BUBBLE.ry * size.y / 2 * k;
    const [cx, cy] = toPx(bx, by);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Branches: gently curved marker strokes from the bubble's edge to under each poster
    ctx.strokeStyle = 'rgba(23, 23, 23, 0.85)';
    ctx.lineWidth = 0.011 * k;
    posterCentres.forEach(({ x, y }, i) => {
        const [px, py] = toPx(x, y);
        const angle = Math.atan2(py - cy, px - cx);
        const sx = cx + Math.cos(angle) * rx * 1.04, sy = cy + Math.sin(angle) * ry * 1.04;
        const mx = (sx + px) / 2, my = (sy + py) / 2;
        const bend = (i % 2 ? -1 : 1) * 0.08 * Math.hypot(px - sx, py - sy);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(mx - Math.sin(angle) * bend, my + Math.cos(angle) * bend, px, py);
        ctx.stroke();
    });

    // Bubble: two loose red passes, like it was drawn by hand
    ctx.strokeStyle = 'rgba(244, 53, 53, 0.9)';
    ctx.lineWidth = 0.013 * k;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.03, 0.1, Math.PI * 2 - 0.05);
    ctx.stroke();
    ctx.lineWidth = 0.008 * k;
    ctx.beginPath();
    ctx.ellipse(cx + 0.006 * k, cy - 0.004 * k, rx * 1.03, ry * 0.97, 0.04, Math.PI * 1.1, Math.PI * 2.9);
    ctx.stroke();

    ctx.fillStyle = '#171717';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitText(ctx, 'PROJECTS', BOARD_FONTS.title, 0.11 * k, rx * 1.6);
    ctx.fillText('PROJECTS', cx, cy - ry * 0.12);
    ctx.fillStyle = '#4b5163';
    fitText(ctx, 'click to explore', BOARD_FONTS.script, 0.075 * k, rx * 1.5);
    ctx.fillText('click to explore', cx, cy + ry * 0.45);

    return makeCanvasTexture(canvas);
}

// One poster model per project, with its paper re-textured
function makeProjectPoster(posterScene, project, screenshot, height) {
    const model = posterScene.clone(true);
    model.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material.map) { // the paper (the tape has no texture)
            const paper = child.material.map.image;
            child.material = child.material.clone();
            child.material.map = drawProjectPoster(project, screenshot, paper);
        }
    });

    // Scale to height, centre it, and sit its back flush at z = 0 (it faces +z)
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.setScalar(height / size.y);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, center.y, box.min.z));

    const poster = new THREE.Group();
    poster.name = `Poster: ${project.title}`;
    poster.add(model);
    return poster;
}

async function loadWhiteboard(boardDownload, posterDownload) {
    const [boardGltf, posterGltf, screenshots] = await Promise.all([
        boardDownload,
        posterDownload,
        Promise.all(BOARD_PROJECTS.map(p => loadImage(p.image))),
        loadBoardFonts(),
    ]);
    if (!boardGltf) return;

    const model = boardGltf.scene;
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.setScalar(WHITEBOARD.width / size.x);

    // Put the wrapper's origin at the bottom-centre of the board's back face, so it sits flush on the wall
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, box.min.y, box.max.z));

    model.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
    });

    const board = new THREE.Group();
    board.name = "Whiteboard";
    board.add(model);
    board.updateMatrixWorld(true);

    // The writing surface, in the board's own space (without the marker tray)
    const surfaceMesh = model.getObjectByName("WhiteBoard_low__0") ?? model;
    const surfaceBox = new THREE.Box3().setFromObject(surfaceMesh);
    const surface = surfaceBox.getSize(new THREE.Vector3());

    // Everything pinned to the board goes in `face`: origin at the surface centre, +z out of
    // the board (the board faces -z in its own space), +x right as seen from the room
    const face = new THREE.Group();
    face.position.set(
        (surfaceBox.min.x + surfaceBox.max.x) / 2,
        (surfaceBox.min.y + surfaceBox.max.y) / 2,
        surfaceBox.min.z
    );
    face.rotation.y = Math.PI;
    board.add(face);

    const posterCentres = BOARD_PROJECTS.map(p => ({ x: p.x * surface.x / 2, y: p.y * surface.y / 2 }));

    const drawing = new THREE.Mesh(
        new THREE.PlaneGeometry(surface.x, surface.y),
        new THREE.MeshStandardMaterial({
            map: drawMindMap(surface, posterCentres),
            transparent: true,
            roughness: 0.6,
            polygonOffset: true,
            polygonOffsetFactor: -2,
        })
    );
    drawing.position.z = 0.002;
    drawing.receiveShadow = true;
    face.add(drawing);

    if (posterGltf) {
        BOARD_PROJECTS.forEach((project, i) => {
            const poster = makeProjectPoster(posterGltf.scene, project, screenshots[i], BOARD_POSTER.height * surface.y);
            poster.position.set(posterCentres[i].x, posterCentres[i].y, 0.006);
            poster.rotation.z = THREE.MathUtils.degToRad(project.tilt);
            // Its own clickable object (found before the board when a click hits it): opens its project card
            poster.userData.interactive = true;
            poster.userData.project = project;
            prepareGlow(poster);
            face.add(poster);
        });
    }

    board.position.copy(WHITEBOARD.position);
    board.rotation.y = WHITEBOARD.rotationY;

    // Clicking the board anywhere but a poster opens the portfolio at the Projects section
    board.userData.interactive = true;
    prepareGlow(board);
    intersectObjects.push(board);

    scene.add(board);
}

// ---------- Loading: download everything, prepare it, then hide the loading screen ----------
// Every model downloads at once while the loading screen is up, and the screen stays until each one
// is in the scene with its shaders compiled, so nothing pops in or stutters after it closes.
const DOWNLOAD_SHARE = 90; // % of the progress bar for downloading; the rest is preparing the scene
const downloads = new Map(); // url -> { loaded, total } in bytes

// Download a model and feed the progress bar. `expectedBytes` stands in for the file's size
// until the server reports it.
function download(url, expectedBytes) {
    downloads.set(url, { loaded: 0, total: expectedBytes });
    return loader.loadAsync(url, (xhr) => {
        const d = downloads.get(url);
        if (xhr.lengthComputable && xhr.total > 0) d.total = xhr.total;
        d.loaded = Math.min(xhr.loaded, d.total);
        let loaded = 0, total = 0;
        downloads.forEach(v => { loaded += v.loaded; total += v.total; });
        setProgress(DOWNLOAD_SHARE * loaded / total);
    });
}

// Like download(), but a failure only leaves that model out instead of stopping the page
function downloadOptional(url, expectedBytes) {
    return download(url, expectedBytes).catch(err => {
        console.error(`Failed to load ${url}`, err);
        return null;
    });
}

// Recolour the room, mark its clickable objects, and add it to the scene
function setupRoom(glb) {
    const meshColors = {
        "Wall":       0x8892B0,  // light grey wall
        "Table":      0x8892B0,  // light grey
        "Mousepad":   0xF43535,  // red
        "Plane001":   0x171717,  // black top
        "FloorPlanks":0x8892B0,  // light grey floor
        "Plane002":   0x171717,  // black floor
        "Plane003":   0x8892B0,  // back walls
        "Drawer020":  0x8892B0,
        "Drawer021":  0x8892B0,
        "Drawer022":  0x8892B0,
        "Drawer":     0x6c748b,
        "BookCactus": 0x6c748b,
        "Plane028":   0x171717,
        "Cube070":    0x171717,
        "Cube070_1":  0x228B22,
        "Cube060":    0x171717,
        "Cube060_1":  0x000000,
        "Cube060_2":  0x171717,
        "Cube060_3":  0xF43535,
        "Cube060_4":  0x6c748b,  // books
        "Cube060_5":  0xF43535,
        "Cube060_6":  0xFFFFFF,
        "Cube084_2":  0x000000,
        "Cube084_1":  0xF43535,
        "Cube084":    0xFFFFFF,
        "Cube004":    0xFFFFFF,  // cup
        "Plane029_1": 0x171717,
        "Plane029":   0xFFFFFF,  // window
        "Plane022":   0x171717,
        "Plane022_1": 0xF43535,
        "Plane023_1": 0xF43535,
        "Plane023":   0x171717,
        "Cube073":    0x171717,
        "Cube073_1":  0xF43535,
        "Cube073_2":  0xFFFFFF,  // backpack
        "Cube048_1":  0x228B22,  // book
        "Cube048":    0x171717,  // book pages
        "Cube005_3":  0x171717,
        "Cube005_1":  0x228B22,  // green rubix
        "Poster":     0xFFFFFF,
        "Cube092_1":  0x228B22,  // skateboard
        "Cube093":    0xFFFFFF,
        "Cube093_1":  0x171717,
        "Cube006":    0xFFFFFF,
        "Cube017_1":  0xFFFFFF,
    };
    const hidden = new Set(["Plane030", "Plane030_1", "Plane030_2", "Cube018", "Cube018_1"]);

    const hsl = {};
    glb.scene.traverse(child => {
        if (intersectObjectsNames.includes(child.name)) {
            child.userData.interactive = true;
            intersectObjects.push(child);
        }
        if (hidden.has(child.name)) child.visible = false;
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        if (meshColors[child.name] !== undefined) {
            child.material = child.material.clone();
            child.material.color.set(meshColors[child.name]);
        } else {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((mat, i) => {
                if (!mat.color) return;
                mat.color.getHSL(hsl);
                if (hsl.h >= 0.65 && hsl.h <= 0.85 && hsl.s > 0.15) {
                    const newMat = mat.clone();
                    newMat.color.set(0xF43535);
                    if (Array.isArray(child.material)) child.material[i] = newMat;
                    else child.material = newMat;
                }
            });
        }
    });

    intersectObjects.forEach(prepareGlow);

    scene.add(glb.scene);
}

async function loadEverything() {
    const roomDownload = download("/portfolio_room.glb", 250e3);
    const bikeDownload = downloadOptional(BIKE.url, 3.4e6);
    const dogDownload = downloadOptional(DOG.url, 55e3);
    const boardDownload = downloadOptional(WHITEBOARD.url, 40e3);
    const posterDownload = downloadOptional(BOARD_POSTER.url, 15e3);

    let glb;
    try {
        glb = await roomDownload;
    } catch (error) {
        console.error(error);
        loading.querySelector('h2').textContent = "Couldn't load the room";
        loading.querySelector('p').textContent = 'Please refresh the page, or use the bar at the bottom of the screen.';
        quickNav.classList.remove('hidden');
        return;
    }

    setupRoom(glb);
    setupLights(); // before the other models are prepared, so their shaders compile for the final lighting
    // Each prepared model moves the bar a step through the last 10%, so it doesn't look stuck
    const prepared = [
        addPosterLogo(glb.scene),
        loadBike(bikeDownload),
        loadDog(dogDownload),
        loadWhiteboard(boardDownload, posterDownload),
    ];
    const step = (100 - DOWNLOAD_SHARE) / (prepared.length + 1);
    await Promise.all(prepared.map(p => p
        .catch(err => console.error(err))
        .then(() => setProgress(shownProgress + step))));

    // Compile the remaining shaders and upload every texture now, instead of during the first
    // frames after the loading screen closes, then let one frame render behind the screen
    try { await renderer.compileAsync(scene, camera); } catch { /* only an optimisation */ }
    scene.traverse(o => o.isMesh && [].concat(o.material)
        .forEach(m => Object.values(m).forEach(v => v?.isTexture && renderer.initTexture(v))));
    await new Promise(requestAnimationFrame);

    setProgress(100);
    loading.classList.add('hidden');
    if (window.startLogoAnimation) window.startLogoAnimation();
    else window.showWelcome();
}
loadEverything();

// ---------- Wall poster: blank until the welcome closes, then the intro logo ----------
// The model's "HELLO, WORLD." is 3D text geometry, so it's hidden as soon as the
// room loads. A canvas-textured panel sits over the poster's front face and appears
// when revealPosterLogo() runs. The poster is moved from the side wall to LOGO_POSTER.
const posterSwap = { panel: null, pending: false };

// Where the poster hangs: on the window (-z) wall, just left of the window and level with it.
// The wall face is at z ≈ -4.38, the desk ends at x ≈ -2.05 and the window spans
// x 0.04 .. 2.23, y 3.53 .. 5.96 (the poster is about 1.63 wide and 1.73 tall).
const LOGO_POSTER = {
    position: new THREE.Vector3(-1.0, 3.88, -4.37), // bottom-centre of its back, against the wall
    rotationY: -Math.PI / 2,                        // the model's poster faces +x; turn it to face +z, into the room
};

async function addPosterLogo(root) {
    const oldText = root.getObjectByName('Text001') || root.getObjectByName('Text.001');
    if (oldText) oldText.visible = false;

    const poster = root.getObjectByName('Poster');
    if (!poster) return;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(poster); // as modelled: on the side wall, facing +x
    const center = box.getCenter(new THREE.Vector3());
    const width = (box.max.z - box.min.z) * 0.94;
    const height = (box.max.y - box.min.y) * 0.94;

    // Hang the poster (and the logo panel) on a mount whose origin is the bottom-centre of its back,
    // then move the mount to its new spot
    const mount = new THREE.Group();
    mount.name = "Logo poster";
    mount.position.set(box.min.x, box.min.y, center.z);
    scene.add(mount);
    mount.attach(poster);

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = Math.round(1024 * (height / width));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 1 })
    );
    panel.rotation.y = Math.PI / 2; // face the poster's front (+x on the mount)
    panel.position.set(box.max.x - box.min.x + 0.004, (box.max.y - box.min.y) / 2, 0);
    panel.receiveShadow = true;
    panel.visible = false;
    mount.add(panel);

    mount.position.copy(LOGO_POSTER.position);
    mount.rotation.y = LOGO_POSTER.rotationY;
    posterSwap.panel = panel;
    if (posterSwap.pending) revealPosterLogo();

    // Canvas text needs the web fonts to be ready, or it falls back to system fonts
    await loadPosterFonts();
    drawPosterLogo(canvas);
    texture.needsUpdate = true;

    // Compile its shader and upload its texture while the loading screen is up, so the reveal
    // doesn't stall a frame (three.js skips hidden objects, so show it briefly behind the screen)
    if (!panel.visible) {
        panel.visible = true;
        try { await renderer.compileAsync(panel, camera, scene); } catch { /* only an optimisation */ }
        renderer.initTexture(texture);
        panel.visible = false;
    }
}

function revealPosterLogo() {
    const { panel } = posterSwap;
    if (!panel) { posterSwap.pending = true; return; }
    posterSwap.pending = false;
    if (panel.visible) return;
    panel.visible = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    panel.material.opacity = 0;
    panel.scale.setScalar(0.85);
    gsap.to(panel.material, { opacity: 1, duration: 0.5, ease: 'power1.out' });
    gsap.to(panel.scale, { x: 1, y: 1, z: 1, duration: 0.6, ease: 'back.out(2)' });
}

// ---------- Lights ----------
function setupLights() {
    scene.add(new THREE.AmbientLight(0xB2BEB5, 0.3));

    const sun = new THREE.DirectionalLight(0xffffd0, 1.5);
    sun.position.set(15, 25, 10);
    sun.castShadow = true;
    sun.shadow.camera.near = 0.1;
    sun.shadow.camera.far = 50;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    const shadowMapSize = sizes.width < 800 ? 1024 : 2048;
    sun.shadow.mapSize.width = shadowMapSize;
    sun.shadow.mapSize.height = shadowMapSize;
    sun.shadow.bias = -0.001;
    scene.add(sun);

    const fillLight = new THREE.DirectionalLight(0xD3D3D3, 0.5);
    fillLight.position.set(-8, 12, 0);
    scene.add(fillLight);
}

// ---------- Camera ----------
const camera = new THREE.PerspectiveCamera(45, sizes.width / sizes.height, 0.1, 1000);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minPolarAngle = Math.PI / 4;
controls.maxPolarAngle = Math.PI / 2;
controls.minAzimuthAngle = 0;
controls.maxAzimuthAngle = Math.PI / 2;

controls.target.set(-1, 3, -1.5);
camera.position.set(14.7, 8.2, 6.1);

// Desktop framing is ~18 units away. The room is width-limited on portrait
// screens, so move back just enough to keep most of it in view, accepting a
// slight crop at the edges rather than leaving the room tiny.
const BASE_DISTANCE = 18.2;
function idealDistance(aspect) {
    if (aspect >= 1.3) return BASE_DISTANCE;
    return BASE_DISTANCE * Math.pow(1.3 / aspect, 0.5);
}

// The room sits inside a closed backdrop box (Plane003, walls at x/z = ±34.2). At the
// far-left/right rotation limits the camera points straight along an axis, so any
// distance past the nearest wall puts it outside the box, staring at the back of a wall.
const BACKDROP_HALF_SIZE = 34.2;
const MAX_DISTANCE = BACKDROP_HALF_SIZE - Math.max(Math.abs(controls.target.x), Math.abs(controls.target.z)) - 0.5;

function frameCamera() {
    const dist = Math.min(idealDistance(sizes.width / sizes.height), MAX_DISTANCE);
    controls.minDistance = Math.min(10, dist * 0.6);
    controls.maxDistance = Math.min(MAX_DISTANCE, Math.max(30, dist * 1.4));
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.update();
}
frameCamera();

// ---------- GSAP animations ----------
function jumpObject(object) {
    if (gsap.isTweening(object.position)) return;
    const y = object.position.y;
    gsap.timeline()
        .to(object.position, { y: y + 0.5, duration: 0.3, ease: "power2.out" })
        .to(object.position, { y, duration: 0.3, ease: "bounce.out" });
}

// Lift the front wheel, hold it, then drop back down with a bounce
function wheelie(bike) {
    const rot = bike.userData.pivot.rotation;
    if (gsap.isTweening(rot)) return;
    gsap.timeline()
        .to(rot, { x: -BIKE.wheelieAngle, duration: 0.35, ease: "power2.out" })
        .to(rot, { x: -BIKE.wheelieAngle * 0.85, duration: 0.4, ease: "sine.inOut" })
        .to(rot, { x: 0, duration: 0.6, ease: "bounce.out" });
}

function spinObject(object) {
    if (gsap.isTweening(object.rotation)) return;
    gsap.to(object.rotation, {
        y: object.rotation.y + Math.PI * 2,
        duration: 1,
        ease: "power2.inOut"
    });
}

function showFloatText(message) {
    floatTextContent.textContent = message;
    floatText.classList.remove('hidden');
    floatText.getBoundingClientRect(); // force reflow so the transition fires
    floatText.classList.add('visible');
    clearTimeout(floatTextTimeout);
    floatTextTimeout = setTimeout(() => {
        floatText.classList.remove('visible');
        floatTextTimeout = setTimeout(() => floatText.classList.add('hidden'), 600);
    }, 3000);
}

// ---------- Resize ----------
function onResize() {
    sizes.width = window.innerWidth;
    sizes.height = window.innerHeight;
    camera.aspect = sizes.width / sizes.height;
    camera.updateProjectionMatrix();
    renderer.setSize(sizes.width, sizes.height);
    frameCamera();
}
window.addEventListener("resize", onResize);

// ---------- Pointer interaction ----------
function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerVec.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointerVec, camera);
    const hits = raycaster.intersectObjects(intersectObjects, true);
    return hits.length ? findInteractive(hits[0].object) : null;
}

canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || anyPopupOpen()) return;
    const now = performance.now();
    if (now - lastRaycastTime < 50) return;
    lastRaycastTime = now;
    setHover(pickAt(event.clientX, event.clientY));
});
canvas.addEventListener('pointerleave', clearHover);

// Treat a press as a click only if the pointer barely moved (so orbiting doesn't trigger objects)
let pressStart = null;
canvas.addEventListener('pointerdown', (e) => { pressStart = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
    if (!pressStart) return;
    const moved = Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y);
    pressStart = null;
    if (moved > 8 || anyPopupOpen()) return;
    const hit = pickAt(e.clientX, e.clientY);
    if (hit) handleObjectClick(hit);
});

const FLOAT_LINES = {
    Mug: "if you clicked this I probably already had coffee",
    Chair: "thats my spot.",
    Backpack: "Couldn't think of a bag joke",
    Can1: "Hairspray: Don't talk to me right now, I'm feeling super stiff.",
    Can2: "Whipped Cream: You need to lighten up—I’m always ready to top things off!",
    Can3: "Air Freshener: Honestly, you both stink at telling jokes.",
    Cactus: "What type of plant sneaks up on you? An am-bush.",
    "Rubix Cube": "Still faster at CSS than solving this.",
    Pokeball: "Gotta commit 'em all.",
};
const SPINNERS = new Set(["Chair", "Backpack"]);

function handleObjectClick(hit) {
    const name = hit.name;

    if (name === "Portfolio") return openPortfolio();
    if (hit.userData.project) return openProjectCard(hit.userData.project.title);
    if (name === "Whiteboard") return openPortfolio("projects");
    if (name === "Github") return window.open('https://github.com/jordan-hess', '_blank', 'noopener');

    if (name === "Bike") wheelie(hit);
    else if (SPINNERS.has(name)) spinObject(hit);
    else jumpObject(hit);

    if (name === "Skateboard") openPopup(hobbiesPopup);
    else if (name === "Mat") openPopup(matPopup);
    else if (name === "Book") openPopup(storyPopup);
    else if (FLOAT_LINES[name]) showFloatText(FLOAT_LINES[name]);
}

// ---------- Render loop ----------
function animate() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}
animate();
