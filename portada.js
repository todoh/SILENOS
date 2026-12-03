"use strict";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const carousel = document.querySelector("[data-carousel]");
const slideStack = carousel.querySelector("[data-slide-stack]");
const slideControls = carousel.querySelector("[data-slide-controls]");
const slides = [...carousel.querySelectorAll("[data-slide]")];
const slideButtons = [...slideControls.querySelectorAll("button")];
let currentSlide = 0;

function selectSlide(index) {
  currentSlide = (index + slides.length) % slides.length;
  slides.forEach((slide, position) => {
    const current = position === currentSlide;
    slide.hidden = !current;
    slide.classList.toggle("is-current", current);
    slideButtons[position].setAttribute("aria-pressed", String(current));
  });
}

slideButtons.forEach((button, index) => {
  button.addEventListener("click", () => selectSlide(index));
});
slideControls.addEventListener("keydown", event => {
  const offsets = { ArrowLeft: -1, ArrowRight: 1 };
  const offset = offsets[event.key];
  if (!offset) return;
  event.preventDefault();
  selectSlide(currentSlide + offset);
  slideButtons[currentSlide].focus();
});

let swipeStart;
slideStack.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch" || !event.isPrimary) return;
  swipeStart = { x: event.clientX, y: event.clientY };
});
slideStack.addEventListener("pointercancel", () => { swipeStart = undefined; });
slideStack.addEventListener("pointerup", event => {
  if (!swipeStart || !event.isPrimary || event.pointerType !== "touch") return;
  const distanceX = event.clientX - swipeStart.x;
  const distanceY = event.clientY - swipeStart.y;
  swipeStart = undefined;
  if (Math.abs(distanceX) >= 45 && Math.abs(distanceX) > 1.2 * Math.abs(distanceY)) {
    selectSlide(currentSlide + (distanceX < 0 ? 1 : -1));
  }
});
selectSlide(0);
slideStack.setAttribute("aria-live", "polite");
slideControls.hidden = false;

function setupVideoMotion(videos, control) {
  const visibleVideos = new Set();
  let motionEnabled = !reducedMotion.matches;

  function syncMotion() {
    control.textContent = motionEnabled ? "Pausar animaciones" : "Reproducir animaciones";
    videos.forEach(video => {
      if (motionEnabled && visibleVideos.has(video) && !document.hidden) {
        if (video.dataset.src && !video.hasAttribute("src")) video.src = video.dataset.src;
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }

  if ("IntersectionObserver" in window) {
    const visibilityThreshold = 0.25;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({ target, intersectionRatio }) => {
        if (intersectionRatio >= visibilityThreshold) visibleVideos.add(target);
        else visibleVideos.delete(target);
      });
      syncMotion();
    }, { threshold: visibilityThreshold });
    videos.forEach(video => observer.observe(video));
  } else {
    videos.forEach(video => visibleVideos.add(video));
  }

  control.addEventListener("click", () => {
    motionEnabled = !motionEnabled;
    syncMotion();
  });
  reducedMotion.addEventListener("change", event => {
    motionEnabled = !event.matches;
    syncMotion();
  });
  document.addEventListener("visibilitychange", syncMotion);
  syncMotion();
  control.hidden = false;
}

setupVideoMotion(document.querySelectorAll("[data-book-videos] video"), document.querySelector("[data-book-motion]"));
const characterCarousel = document.querySelector("[data-character-carousel]");
const characterPanels = [...characterCarousel.querySelectorAll("[data-character-panel]")];
const characterButtons = [...characterCarousel.querySelectorAll("[data-character-select]")];
const characterArt = characterPanels.map(panel => panel.querySelector("img"));
const characterStills = characterArt.map(image => image.getAttribute("src"));
let currentCharacter = 0;
let animateCharacter = !reducedMotion.matches;
let characterVisible = !("IntersectionObserver" in window);

function showCharacter(index) {
  currentCharacter = (index + characterPanels.length) % characterPanels.length;
  characterPanels.forEach((panel, position) => {
    const active = position === currentCharacter;
    panel.hidden = !active;
    characterButtons[position].setAttribute("aria-pressed", String(active));
    const image = characterArt[position];
    const source = active && animateCharacter && characterVisible && !document.hidden
      ? image.dataset.animation : characterStills[position];
    if (image.getAttribute("src") !== source) image.src = source;
  });
}

characterButtons.forEach((button, index) => button.addEventListener("click", () => showCharacter(index)));
characterCarousel.querySelectorAll("[data-character-step]").forEach(button => {
  button.addEventListener("click", () => showCharacter(currentCharacter + Number(button.dataset.characterStep)));
});
characterCarousel.addEventListener("keydown", event => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  showCharacter(currentCharacter + (event.key === "ArrowRight" ? 1 : -1));
  characterButtons[currentCharacter].focus();
});
const characterStage = characterCarousel.querySelector(".character-stage");
let characterTouch;
characterStage.addEventListener("pointerdown", event => {
  if (event.pointerType === "touch" && event.isPrimary) {
    characterTouch = { x: event.clientX, y: event.clientY };
    characterStage.setPointerCapture(event.pointerId);
  }
});
characterStage.addEventListener("pointercancel", () => { characterTouch = undefined; });
characterStage.addEventListener("pointerup", event => {
  if (!characterTouch || !event.isPrimary) return;
  const x = event.clientX - characterTouch.x;
  const y = event.clientY - characterTouch.y;
  characterTouch = undefined;
  if (Math.abs(x) > 40 && Math.abs(x) > 1.4 * Math.abs(y)) showCharacter(currentCharacter + (x < 0 ? 1 : -1));
});
reducedMotion.addEventListener("change", event => {
  animateCharacter = !event.matches;
  showCharacter(currentCharacter);
});
document.addEventListener("visibilitychange", () => showCharacter(currentCharacter));
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    characterVisible = entry.isIntersecting;
    showCharacter(currentCharacter);
  }).observe(characterStage);
}
characterCarousel.querySelector("[data-character-controls]").hidden = false;
showCharacter(0);

const shelf = document.querySelector("[data-shelf]");
const bookTrack = shelf.querySelector(".book-track");
const shelfControls = shelf.querySelector("[data-shelf-controls]");
const previousBooks = shelfControls.querySelector("[data-shelf-back]");
const nextBooks = shelfControls.querySelector("[data-shelf-next]");

const bookRefresh = document.querySelector("[data-book-refresh]");
const bookStatus = document.querySelector("[data-book-status]");
const bookSelectionKey = "silenos-library-last-selection";
let lastBookSelection = new Set();

try {
  lastBookSelection = new Set(JSON.parse(localStorage.getItem(bookSelectionKey) || "[]"));
} catch {
  // Selections still rotate during the current visit.
}

function selectLibraryBooks() {
  const selectionSize = bookTrack.children.length;
  const candidates = portadaCatalogo.filter(([, href]) => !lastBookSelection.has(href));
  const selected = [];

  for (let index = 0; index < selectionSize; index++) {
    const randomIndex = Math.floor(Math.random() * candidates.length);
    selected.push(candidates[randomIndex]);
    candidates[randomIndex] = candidates[candidates.length - 1];
    candidates.pop();
  }

  const localFile = window.location.protocol === "file:";
  const cards = selected.map(([title, href, image, collection]) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `./${href}${localFile ? "index.html" : ""}`;

    const cover = document.createElement("img");
    cover.src = `./${image}`;
    cover.alt = "";
    cover.loading = "lazy";
    cover.decoding = "async";

    const label = document.createElement("span");
    label.textContent = title;
    link.append(cover, label);

    if (collection) {
      const caption = document.createElement("small");
      caption.textContent = collection;
      link.append(caption);
    }

    item.append(link);
    return item;
  });

  bookTrack.replaceChildren(...cards);
  bookTrack.scrollTo({ left: 0, behavior: "instant" });
  lastBookSelection = new Set(selected.map(([, href]) => href));

  try {
    localStorage.setItem(bookSelectionKey, JSON.stringify([...lastBookSelection]));
  } catch {
    // The books remain usable when storage is disabled.
  }
}

if (typeof portadaCatalogo !== "undefined") {
  selectLibraryBooks();
  bookRefresh.addEventListener("click", async () => {
    if (bookRefresh.getAttribute("aria-disabled") === "true") return;
    bookRefresh.setAttribute("aria-disabled", "true");

    const canAnimate = typeof bookTrack.animate === "function";
    const clear = { opacity: 1, filter: "blur(0px)", transform: "translateY(0)" };
    const mist = { opacity: 0, filter: "blur(5px)", transform: "translateY(-4px)" };
    let fadeOut;

    try {
      if (canAnimate && !reducedMotion.matches) {
        fadeOut = bookTrack.animate([clear, mist], {
          duration: 230, easing: "ease-in", fill: "forwards"
        });
        await fadeOut.finished.catch(() => {});
      }

      selectLibraryBooks();
      syncShelf();
      fadeOut?.cancel();

      if (canAnimate && !reducedMotion.matches) {
        const fadeIn = bookTrack.animate([
          { ...mist, transform: "translateY(5px)" },
          clear
        ], { duration: 420, easing: "cubic-bezier(.2, .65, .25, 1)" });
        await fadeIn.finished.catch(() => {});
      }
      bookStatus.textContent = "Se muestran nueve libros nuevos.";
    } finally {
      fadeOut?.cancel();
      bookRefresh.removeAttribute("aria-disabled");
    }
  });
  bookRefresh.hidden = false;

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    selectLibraryBooks();
    syncShelf();
  });
}

function syncShelf() {
  const start = parseFloat(getComputedStyle(bookTrack).paddingInlineStart);
  const remaining = bookTrack.scrollWidth - bookTrack.clientWidth - bookTrack.scrollLeft;
  previousBooks.setAttribute("aria-disabled", String(bookTrack.scrollLeft <= start + 2));
  nextBooks.setAttribute("aria-disabled", String(remaining <= 2));
}

function moveShelf(button, direction) {
  if (button.getAttribute("aria-disabled") === "true") return;
  const firstBook = bookTrack.firstElementChild;
  const step = firstBook.nextElementSibling.offsetLeft - firstBook.offsetLeft;
  const visibleBooks = Math.max(1, Math.floor((bookTrack.clientWidth + step - firstBook.offsetWidth - 4) / step));
  bookTrack.scrollBy({ left: direction * step * visibleBooks, behavior: reducedMotion.matches ? "instant" : "smooth" });
}

previousBooks.addEventListener("click", () => moveShelf(previousBooks, -1));
nextBooks.addEventListener("click", () => moveShelf(nextBooks, 1));
bookTrack.addEventListener("scroll", syncShelf, { passive: true });
window.addEventListener("resize", syncShelf);
syncShelf();
shelfControls.hidden = false;

const masthead = document.querySelector(".masthead");
const exploreLink = document.querySelector("[data-explore]");
const playSection = document.querySelector(exploreLink.hash);
const playTitle = playSection.querySelector("h2");
let exploreFrame = 0;

function stopExploring() {
  window.cancelAnimationFrame(exploreFrame);
  exploreFrame = 0;
}

exploreLink.addEventListener("click", event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || reducedMotion.matches) return;
  event.preventDefault();
  stopExploring();

  const start = window.scrollY;
  const end = start + playSection.getBoundingClientRect().top - masthead.getBoundingClientRect().bottom - 12;
  const startedAt = performance.now();
  const duration = 2400;

  function advance(now) {
    const elapsed = Math.min(1, (now - startedAt) / duration);
    const eased = (1 - Math.cos(Math.PI * elapsed)) / 2;
    window.scrollTo({ top: start + (end - start) * eased, behavior: "instant" });
    if (elapsed < 1) {
      exploreFrame = window.requestAnimationFrame(advance);
      return;
    }

    exploreFrame = 0;
    if (location.hash !== exploreLink.hash) history.pushState(null, "", exploreLink.hash);
    playTitle.focus({ preventScroll: true });
  }

  exploreFrame = window.requestAnimationFrame(advance);
});

for (const eventName of ["wheel", "pointerdown", "touchstart", "popstate", "resize"]) {
  window.addEventListener(eventName, stopExploring, { passive: true });
}
window.addEventListener("keydown", event => {
  if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Escape", "Tab"].includes(event.key)) stopExploring();
});
reducedMotion.addEventListener("change", stopExploring);

const opening = document.querySelector("[data-opening]");
const openingStage = opening.querySelector(".hero-stage");

function enableCircleRipple() {
  const picture = openingStage.querySelector(".hero-circle");
  const image = picture.querySelector("img");
  const mesh = openingStage.querySelector(".hero-mesh");
  const meshContext = mesh.getContext("2d");
  const hero = opening.closest(".hero");
  const field = openingStage.querySelector("#hero-ripple feImage");
  const displacement = openingStage.querySelector("#hero-ripple feDisplacementMap");
  const map = document.createElement("canvas");
  const size = map.width = map.height = 96;
  const context = map.getContext("2d");
  if (!context) return;

  // Encode a radial pull and a surrounding curl in the red and green channels.
  const pixels = context.createImageData(size, size);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const x = (column + .5) / size * 2 - 1;
      const y = (row + .5) / size * 2 - 1;
      const radius = Math.hypot(x, y);
      const envelope = Math.max(0, 1 - radius * radius) ** 2;
      const pull = .9 * Math.cos(radius * Math.PI * 2);
      const curl = .65 * Math.sin(radius * Math.PI);
      const pixel = (row * size + column) * 4;
      pixels.data[pixel] = 128 + 255 * envelope * (x * pull - y * curl);
      pixels.data[pixel + 1] = 128 + 255 * envelope * (y * pull + x * curl);
      pixels.data[pixel + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  field.setAttribute("href", map.toDataURL());

  let frame = 0;
  let lastTime = 0;
  let pointer = null;
  let center = null;
  let intensity = 0;
  let pulse = null;
  let releasedAt = 0;
  let meshInView = true;
  let lastMeshTime = -Infinity;
  const stars = [];
  const shockwaves = [];
  const starColors = ["#fcf9ff", "#fcf9ff", "#fcf9ff", "#a4caff", "#aee6c7", "#ffe4a0", "#ff9d91"];

  function drawMesh(bounds, center, strength, time) {
    if (!meshContext) return;
    const area = mesh.getBoundingClientRect();
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(area.width * density);
    const pixelHeight = Math.round(area.height * density);
    if (mesh.width !== pixelWidth) mesh.width = pixelWidth;
    if (mesh.height !== pixelHeight) mesh.height = pixelHeight;
    meshContext.setTransform(density, 0, 0, density, 0, 0);
    meshContext.clearRect(0, 0, area.width, area.height);

    const starCount = Math.min(2900, Math.round(area.width * area.height / 610));
    while (stars.length < starCount) {
      const luminosity = Math.random() ** 3;
      stars.push({
        x: Math.random(),
        y: Math.random(),
        radius: .38 + luminosity * 1.03,
        opacity: .20 + luminosity * .67,
        color: starColors[Math.floor(Math.random() * starColors.length)],
        phase: Math.random() * Math.PI * 2,
        speed: .65 + Math.random() * 1.2,
      });
    }

    const drift = reducedMotion.matches ? 0 : 1;
    const phase = time * .00068;
    const reach = Math.min(230, Math.max(108, bounds.width * .37));
    const activeStars = [];
    for (let index = shockwaves.length - 1; index >= 0; index--) {
      const { start, duration } = shockwaves[index];
      if (time >= start + duration) shockwaves.splice(index, 1);
    }
    const fronts = shockwaves.map(wave => {
      const progress = Math.max(0, (time - wave.start) / wave.duration);
      return {
        x: wave.x,
        y: wave.y,
        radius: progress * wave.distance,
        strength: Math.min(1, progress * 12) * (1 - progress) ** 1.15,
      };
    });
    for (let index = 0; index < starCount; index++) {
      const star = stars[index];
      const x = star.x * (area.width + 24) - 12;
      const y = star.y * (area.height + 24) - 12;
      const dx = center ? (area.left + x - center.x) / reach : 0;
      const dy = center ? (area.top + y - center.y) / reach : 0;
      const radius = Math.hypot(dx, dy);
      const influence = center ? Math.max(0, 1 - radius * radius) ** 2 * strength : 0;
      const pull = Math.cos(radius * Math.PI * 2) * influence * 85;
      const curl = Math.sin(radius * Math.PI) * influence * 90;
      const brightness = Math.abs(influence);
      let starX = x + drift * Math.sin(y * .013 + x * .004 - phase) * 8 + dx * pull - dy * curl;
      let starY = y + drift * Math.sin(x * .012 - y * .004 + phase * .85) * 8 + dy * pull + dx * curl;
      let flash = 0;
      for (const front of fronts) {
        const fromX = x - front.x;
        const fromY = y - front.y;
        const distance = Math.hypot(fromX, fromY);
        const offset = (distance - front.radius) / 110;
        if (Math.abs(offset) >= 1) continue;
        const envelope = (1 - offset * offset) ** 2 * front.strength;
        const ripple = Math.sin(offset * Math.PI * 2);
        const push = ripple * envelope * 9 / Math.max(distance, 12);
        starX += fromX * push;
        starY += fromY * push;
        flash += Math.max(0, ripple) * envelope * .16;
      }
      const twinkle = 1 - drift * (.18 + .17 * Math.sin(phase * star.speed + star.phase));

      meshContext.fillStyle = star.color;
      if (star.radius > 1.2) {
        meshContext.globalAlpha = star.opacity * twinkle * .095;
        meshContext.beginPath();
        meshContext.arc(starX, starY, star.radius * 2.45, 0, Math.PI * 2);
        meshContext.fill();
      }
      meshContext.globalAlpha = Math.min(1, star.opacity * twinkle + brightness * .44 + flash);
      meshContext.beginPath();
      meshContext.arc(starX, starY, star.radius + brightness * .36, 0, Math.PI * 2);
      meshContext.fill();
      if (brightness > .07 && star.opacity > .25) activeStars.push({ x: starX, y: starY, brightness });
    }

    meshContext.strokeStyle = "#a9caff";
    meshContext.lineWidth = .75;
    for (let index = 0; index < activeStars.length; index++) {
      const star = activeStars[index];
      let neighbor;
      let distance = 55;
      for (let next = index + 1; next < activeStars.length; next++) {
        const candidate = activeStars[next];
        const gap = Math.hypot(star.x - candidate.x, star.y - candidate.y);
        if (gap < distance) {
          distance = gap;
          neighbor = candidate;
        }
      }
      if (!neighbor) continue;
      meshContext.globalAlpha = Math.min(star.brightness, neighbor.brightness) * (1 - distance / 65) * .72;
      meshContext.beginPath();
      meshContext.moveTo(star.x, star.y);
      meshContext.lineTo(neighbor.x, neighbor.y);
      meshContext.stroke();
    }
  }

  function draw(time) {
    frame = 0;
    const easing = 1 - Math.exp(-Math.min(Math.max(1, time - lastTime), 50) / 85);
    lastTime = time;
    const bounds = image.getBoundingClientRect();
    const width = image.offsetWidth;
    if (!width || !bounds.width) {
      picture.classList.remove("is-rippling");
      center = null;
      intensity = 0;
      return;
    }

    const visible = !opening.classList.contains("is-film");
    let position = pointer;
    let target = position ? 1 : 0;
    if (pulse && visible) {
      const progress = (time - pulse.start) / pulse.duration;
      if (progress >= 1) {
        pulse = null;
      } else if (progress >= 0) {
        position = pulse.position ?? {
          x: bounds.left + bounds.width * (-.22 + 1.4 * progress),
          y: bounds.top + bounds.height * (.55 - .32 * Math.sin(progress * Math.PI)),
        };
        target = Math.sin(progress * Math.PI) ** .8;
      }
    }
    if (!visible || reducedMotion.matches) target = 0;

    let distance = 0;
    if (position && target) {
      center ??= { ...position };
      center.x += (position.x - center.x) * easing;
      center.y += (position.y - center.y) * easing;
      distance = Math.hypot(position.x - center.x, position.y - center.y);
    }
    intensity += (target - intensity) * easing;
    if (intensity < .01 && !target) {
      center = null;
      intensity = 0;
    }

    const rebound = releasedAt && !target ? Math.cos((time - releasedAt) / 75) : 1;
    if (time - lastMeshTime >= 28 || !visible) {
      drawMesh(bounds, center, intensity * rebound, time);
      lastMeshTime = time;
    }
    const diameter = width * .74;
    const radius = diameter / 2;
    const x = center && (center.x - bounds.left) * width / bounds.width;
    const y = center && (center.y - bounds.top) * width / bounds.width;
    const affectsCircle = Boolean(center && x > -radius && x < width + radius && y > -radius && y < width + radius);
    if (affectsCircle) {
      field.setAttribute("x", x - radius);
      field.setAttribute("y", y - radius);
      field.setAttribute("width", diameter);
      field.setAttribute("height", diameter);
      displacement.setAttribute("scale", width * .31 * intensity);
    }
    picture.classList.toggle("is-rippling", affectsCircle);
    const drifting = visible && meshInView && meshContext && !reducedMotion.matches;
    if (drifting || (pulse && visible) || distance > .25 || Math.abs(target - intensity) > .005) {
      frame = requestAnimationFrame(draw);
    }
  }

  function release() {
    if (pointer || pulse) releasedAt = performance.now();
    pointer = null;
    pulse = null;
    if (intensity) scheduleRipple();
  }

  function scheduleRipple() {
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(draw);
    }
  }

  hero.addEventListener("pointermove", event => {
    if (event.pointerType === "touch" || reducedMotion.matches) return;
    const { top, bottom } = mesh.getBoundingClientRect();
    if (event.clientY < top || event.clientY >= bottom) {
      release();
      return;
    }
    pulse = null;
    releasedAt = 0;
    pointer = { x: event.clientX, y: event.clientY };
    scheduleRipple();
  }, { passive: true });
  picture.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch" || reducedMotion.matches) return;
    releasedAt = 0;
    pulse = { start: performance.now(), duration: 920, position: { x: event.clientX, y: event.clientY } };
    scheduleRipple();
  });
  hero.addEventListener("click", event => {
    if (event.button !== 0 || !event.detail || event.pointerType === "touch" || reducedMotion.matches
        || opening.classList.contains("is-film") || event.target.closest("a, button")) return;
    const area = mesh.getBoundingClientRect();
    const x = event.clientX - area.left;
    const y = event.clientY - area.top;
    if (x < 0 || x >= area.width || y < 0 || y >= area.height) return;

    const distance = Math.hypot(Math.max(x, area.width - x), Math.max(y, area.height - y)) + 110;
    if (shockwaves.length >= 5) shockwaves.shift();
    shockwaves.push({ x, y, start: performance.now(), distance, duration: Math.min(3600, distance * 2.4) });
    scheduleRipple();
  });
  hero.addEventListener("pointerleave", event => {
    if (event.pointerType !== "touch") release();
  });
  openingStage.addEventListener("pointercancel", release);
  window.addEventListener("scroll", release, { passive: true });
  window.addEventListener("blur", release);
  reducedMotion.addEventListener("change", () => {
    shockwaves.length = 0;
    release();
    cancelAnimationFrame(frame);
    frame = 0;
    center = null;
    intensity = 0;
    lastMeshTime = -Infinity;
    picture.classList.remove("is-rippling");
    scheduleRipple();
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => {
    lastMeshTime = -Infinity;
    scheduleRipple();
  }).observe(mesh);
  if ("IntersectionObserver" in window) new IntersectionObserver(([entry]) => {
    meshInView = entry.isIntersecting;
    if (meshInView) scheduleRipple();
  }).observe(mesh);
  window.addEventListener("scroll", scheduleRipple, { passive: true });
  if (!reducedMotion.matches && (!location.hash || location.hash === "#inicio")) {
    pulse = { start: performance.now() + 400, duration: 1550 };
  }
  scheduleRipple();
}

enableCircleRipple();

const scrollTargets = [...document.querySelectorAll("[data-scroll-scene], [data-scroll-depth], [data-reveal]")].map(node => ({
  node,
  depth: node.matches("[data-scroll-scene], [data-scroll-depth]"),
  reveal: node.hasAttribute("data-reveal"),
}));
let scrollFrame = 0;

function clampToUnit(value) {
  return Math.min(1, Math.max(0, value));
}

function updateScrollMotion() {
  scrollFrame = 0;
  if (reducedMotion.matches) return;

  const viewportBottom = window.innerHeight;
  const viewportTop = masthead.getBoundingClientRect().bottom;
  const viewportHeight = Math.max(1, viewportBottom - viewportTop);

  // Read layout before writing styles. Only the children of reveal targets are moved.
  const openingBounds = opening.getBoundingClientRect();
  const openingTravel = Math.max(1, openingBounds.height - openingStage.offsetHeight);
  const openingProgress = clampToUnit((viewportTop - openingBounds.top) / openingTravel);
  const bounds = scrollTargets.map(({ node }) => node.getBoundingClientRect());
  opening.style.setProperty("--opening", openingProgress.toFixed(4));
  opening.classList.toggle("is-film", openingProgress >= .55);
  scrollTargets.forEach(({ node, depth, reveal }, index) => {
    const { top, bottom, height } = bounds[index];
    if (depth) {
      const travel = clampToUnit((viewportBottom - top) / (viewportHeight + height));
      node.style.setProperty("--scroll-depth", (travel * 2 - 1).toFixed(4));
    }
    if (reveal) {
      const fromBottom = (viewportBottom - top) / Math.min(viewportHeight * .45, 86 + height * .51);
      const fromTop = (bottom - viewportTop) / Math.min(viewportHeight * .36, 44 + height * .48);
      const visibility = clampToUnit(Math.min(fromBottom, fromTop));
      const presence = visibility * visibility * (3 - 2 * visibility);
      node.style.setProperty("--scroll-presence", presence.toFixed(4));
      node.style.setProperty("--scroll-side", fromBottom < fromTop ? "1" : "-1");
    }
  });
}

function scheduleScrollMotion() {
  if (!scrollFrame && !reducedMotion.matches) {
    scrollFrame = window.requestAnimationFrame(updateScrollMotion);
  }
}

function syncScrollMotionPreference() {
  document.documentElement.classList.toggle("scroll-motion", !reducedMotion.matches);
  scheduleScrollMotion();
}

window.addEventListener("scroll", scheduleScrollMotion, { passive: true });
window.addEventListener("resize", scheduleScrollMotion);
window.addEventListener("pageshow", scheduleScrollMotion);
reducedMotion.addEventListener("change", syncScrollMotionPreference);
if ("ResizeObserver" in window) {
  new ResizeObserver(scheduleScrollMotion).observe(document.body);
}
syncScrollMotionPreference();
