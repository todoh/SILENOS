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

const shelf = document.querySelector("[data-shelf]");
const bookTrack = shelf.querySelector(".book-track");
const shelfControls = shelf.querySelector("[data-shelf-controls]");
const previousBooks = shelfControls.querySelector("[data-shelf-back]");
const nextBooks = shelfControls.querySelector("[data-shelf-next]");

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

const characterVideos = [...document.querySelectorAll("[data-video]")];
const arandela = characterVideos[0];
let motionChosen = false;

function playCharacter(video) {
  characterVideos.forEach(other => {
    if (other !== video) other.pause();
  });
  if (!video.hasAttribute("src")) video.src = `./portada-medios/gif-${video.dataset.video}.mp4`;
  video.play().catch(() => {
    // The poster stays available when browser playback is disabled.
  });
}

characterVideos.forEach(video => {
  const button = video.nextElementSibling;
  const playLabel = button.getAttribute("aria-label");
  const pauseLabel = playLabel.replace("Reproducir", "Pausar");

  function syncMotionButton() {
    const playing = !video.paused;
    button.classList.toggle("is-playing", playing);
    button.setAttribute("aria-label", playing ? pauseLabel : playLabel);
  }

  button.addEventListener("click", () => {
    motionChosen = true;
    if (video.paused) playCharacter(video);
    else video.pause();
  });
  video.addEventListener("play", syncMotionButton);
  video.addEventListener("pause", syncMotionButton);
  video.addEventListener("error", syncMotionButton);
  syncMotionButton();
  button.hidden = false;
});

if ("IntersectionObserver" in window) {
  const motionObserver = new IntersectionObserver(entries => {
    entries.forEach(({ target, intersectionRatio }) => {
      if (intersectionRatio < .6) target.pause();
      else if (target === arandela && !motionChosen && !reducedMotion.matches) playCharacter(arandela);
    });
  }, { threshold: .6 });
  characterVideos.forEach(video => motionObserver.observe(video));
}
reducedMotion.addEventListener("change", event => {
  if (event.matches) characterVideos.forEach(video => video.pause());
});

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
