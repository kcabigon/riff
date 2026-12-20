import { gsap } from "gsap";

// The coordinates below are measured on the two original captures, in
// percent of the whole image. Cropping the preview never changes the zoom.
type Box = [left: number, top: number, width: number, height: number];

function animate(media: HTMLElement, image: HTMLImageElement) {
  const front = media.querySelector<HTMLElement>("[data-before]")!;
  const back = media.querySelector<HTMLElement>("[data-after]")!;
  const effects = media.querySelector<HTMLElement>("[data-effects]")!;
  const mobile = image.naturalHeight > image.naturalWidth;
  const tl = gsap.timeline({
    paused: true,
    defaults: { ease: "power2.inOut", duration: 0.75 },
  });

  // Lift only the changing part of the real capture, at its native
  // resolution. A solid backing hides the original until the piece lands.
  function piece([x, y, w, h]: Box, paint = "#fff") {
    const mask = document.createElement("span");
    const tile = document.createElement("canvas");
    const dx = image.naturalWidth / 100;
    const dy = image.naturalHeight / 100;
    tile.width = Math.round(w * dx);
    tile.height = Math.round(h * dy);
    Object.assign(mask.style, {
      position: "absolute",
      left: x + "%",
      top: y + "%",
      width: w + "%",
      height: h + "%",
      background: paint,
    });
    Object.assign(tile.style, {
      display: "block",
      width: "100%",
      height: "100%",
    });
    tile
      .getContext("2d")
      ?.drawImage(image, -Math.round(x * dx), -Math.round(y * dy));
    mask.append(tile);
    effects.append(mask);
    return tile;
  }

  // Keep the first frame readable while the card settles.
  const start = 0.55;
  tl.set(back, { visibility: "visible" }, start);
  let change = start + 0.35;
  switch (media.dataset.media) {
    case "onboarding":
    case "jarric": {
      const name = media.dataset.media === "onboarding";
      const fields: Box[] = name
        ? mobile
          ? [
              [9, 55, 10.4, 4],
              [9, 62.5, 10.4, 4],
            ]
          : [
              [23, 56, 4.2, 4],
              [23, 65, 4.2, 4],
            ]
        : mobile
          ? [
              [18, 50.3, 33, 4],
              [18, 64, 53, 2.9],
              [18, 66.9, 40, 3],
            ]
          : [
              [30, 42, 11.2, 4],
              [30, 54.5, 30.5, 4],
            ];
      fields.forEach((box, i) => {
        const letters = name ? 4 : [15, 24, 16][i];
        tl.fromTo(
          piece(box),
          { clipPath: "inset(0% 100% 0% 0%)" },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            duration: name ? 0.42 : 0.58,
            ease: "steps(" + letters + ")",
          },
          start + i * 0.62
        );
      });
      change = start;
      break;
    }
    case "reactions":
    case "grouped": {
      const feed = media.dataset.media === "grouped";
      const emoji: Box[] = feed
        ? mobile
          ? [
              [10, 48, 20, 4],
              [30, 48, 19, 4],
              [49, 48, 18, 4],
            ]
          : [
              [19, 46, 9, 5],
              [28, 46, 9.5, 5],
              [37.5, 46, 10, 5],
            ]
        : mobile
          ? [
              [13, 59, 14, 7],
              [28, 59, 22, 7],
              [52, 59, 10, 7],
            ]
          : [
              [21, 60, 7.5, 9],
              [29, 60, 11, 9],
              [41, 60, 7, 9],
            ];
      tl.from(back, { opacity: 0, duration: 0.28 }, start).from(
        emoji.map((box) => piece(box)),
        {
          scale: 0,
          yPercent: 40,
          stagger: 0.15,
          duration: 0.48,
          ease: "back.out(2.8)",
        },
        start + 0.2
      );
      change = start + 0.14;
      break;
    }
    case "chris": {
      // The phone capture has no spine. Wipe between the full-width pages
      // so the shared controls stay in place as the contents come into view.
      if (mobile) {
        tl.fromTo(
          back,
          { clipPath: "inset(0 0 0 100%)" },
          { clipPath: "inset(0 0 0 0%)" },
          start
        );
        break;
      }
      // The desktop cover is centered on its own. Move it half a page
      // right so its left edge meets the spine of the open spread.
      const turn = start + 0.42;
      const perspective = Math.max(1300, media.clientWidth * 3);

      const width = (968 / 2288) * 100;
      const inset = (100 - width) / 2;
      const contents = piece([50 - width, 17.13, width, 72.38], "black");
      tl.set(
        front,
        {
          zIndex: 1,
          transformOrigin: inset + "% 53.32%",
          clipPath: `inset(17.13% ${inset}% 10.49%)`,
        },
        start
      )
        .set(back, { clipPath: "inset(0 0 86% 0)" }, start)
        .to(front, { xPercent: width / 2, duration: turn - start }, start)
        .set(back, { clipPath: "none" }, turn)
        .fromTo(
          contents,
          {
            transformOrigin: "right center",
            transformPerspective: perspective,
            rotationY: 90,
          },
          { rotationY: 0, duration: 0.48, ease: "power1.out" },
          turn + 0.48
        );
      tl.to(
        front,
        {
          transformPerspective: perspective,
          rotationY: -90,
          duration: 0.48,
          ease: "power1.in",
        },
        turn
      ).set(front, { visibility: "hidden" }, turn + 0.48);
      change = turn + 0.48;
      break;
    }
    case "cadence":
      tl.fromTo(
        back,
        { clipPath: "inset(49.9% 0% 49.9% 0%)" },
        { clipPath: "inset(0% 0% 0% 0%)" },
        start
      );
      break;
    case "reveal":
      tl.fromTo(
        back,
        { clipPath: "circle(0% at 50% 65%)" },
        { clipPath: "circle(100% at 50% 65%)", ease: "power2.out" },
        start
      );
      break;
    case "deadline":
      tl.from(
        piece(mobile ? [5, 18, 84, 4.5] : [3, 20, 41, 4]),
        { yPercent: -60, opacity: 0, duration: 0.45, ease: "back.out(2)" },
        start
      );
      change = start;
      break;
    case "season":
      tl.to(front, { xPercent: -100 }, start).from(
        back,
        { xPercent: 100 },
        start
      );
      break;
    case "antenna":
      tl.fromTo(
        back,
        { clipPath: "inset(49.8% 49% 49.8% 49%)" },
        { clipPath: "inset(49.8% 0% 49.8% 0%)", duration: 0.22 },
        start
      ).to(back, {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 0.48,
        ease: "power3.out",
      });
      break;
    case "mentions":
      tl.from(back, { opacity: 0, duration: 0.18 }, start).from(
        piece(mobile ? [48, 46, 16, 4] : [40, 45, 8, 5]),
        { scale: 0.3, opacity: 0, ease: "back.out(2)", duration: 0.42 },
        start + 0.1
      );
      change = start + 0.09;
      break;
    case "annual":
      tl.from(back, { xPercent: 100 }, start).from(
        piece(mobile ? [6, 32, 62, 29] : [18, 37, 25, 36], "#01effc"),
        { scale: 0, ease: "back.out(1.4)", duration: 0.6 },
        start + 0.55
      );
      break;
    case "quotes":
      tl.fromTo(
        back,
        { clipPath: "circle(0% at 36% 77%)" },
        { clipPath: "circle(115% at 36% 77%)" },
        start
      );
      break;
    case "home":
      tl.fromTo(
        back,
        {
          clipPath: mobile ? "inset(14% 7% 75% 7%)" : "inset(13% 22% 72% 22%)",
        },
        { clipPath: "inset(0% 0% 0% 0%)" },
        start
      );
      break;
    case "dashboard":
      tl.to(front, { y: -media.clientHeight }, start).from(
        back,
        { yPercent: 100 },
        start
      );
      break;
    case "derek":
      tl.from(back, { opacity: 0, duration: 0.28 }, start).from(
        piece(mobile ? [9, 52, 69, 7] : [18, 54, 54, 11]),
        { yPercent: 55, opacity: 0, duration: 0.45, ease: "power3.out" },
        start + 0.18
      );
      change = start + 0.14;
      break;
    case "kyle":
      tl.from(back, { opacity: 0, scale: 1.15, duration: 1.2 }, start);
      change = start + 0.6;
      break;
  }
  // Follow the contents below the fold in the tall portrait captures.
  const pan: Record<string, number> = {
    chris: 0.64,
    home: 0.94,
    cadence: 0.73,
  };
  const target = pan[media.dataset.media!];
  if (mobile && target) {
    tl.to(
      back,
      { "--focus": target, duration: 1.5, ease: "power1.inOut" },
      start + 1.42
    );
  }
  tl.call(() => media.setAttribute("data-second", ""), [], change);
  tl.eventCallback("onComplete", () => effects.replaceChildren());
  return tl.play();
}

export function setupFeature(media: HTMLElement) {
  let active = false;
  let delay = 0;
  let timeline: gsap.core.Timeline | undefined;
  const effects = media.querySelector("[data-effects]")!;
  function start() {
    delay = 0;
    // A delayed callback may outlive a frame after a jump or rotation.
    const frames = media.querySelectorAll<HTMLImageElement>("img[data-ready]");
    if (
      !active ||
      timeline ||
      !media.isConnected ||
      frames.length !== 2 ||
      Array.from(frames).some((img) => !img.complete || !img.naturalWidth)
    )
      return;
    timeline = animate(media, frames[1]);
    window.removeEventListener("scroll", ready);
  }
  function ready() {
    if (!active || timeline) return;
    // Do not allocate the canvas patches while the user is swiping through.
    window.clearTimeout(delay);
    delay = window.setTimeout(start, 300);
  }
  function stop() {
    active = false;
    window.removeEventListener("scroll", ready);
    window.clearTimeout(delay);
    delay = 0;
    timeline?.revert();
    timeline = undefined;
    effects.replaceChildren();
    media.removeAttribute("data-second");
  }
  media.addEventListener("frameready", ready);
  return {
    play() {
      active = true;
      window.addEventListener("scroll", ready, { passive: true });
      ready();
    },
    stop,
    cleanup() {
      stop();
      media.removeEventListener("frameready", ready);
    },
  };
}
