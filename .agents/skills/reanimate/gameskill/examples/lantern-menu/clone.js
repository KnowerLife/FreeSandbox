// Clone of the Lantern Menu motion with the Web Animations API, built from the motion spec.
// ?bad=1 builds the first, wrong attempt: linear easings and a slower stagger.
const bad = new URLSearchParams(location.search).has("bad");
const spec = {
  title: { delay: 200, duration: 700, easing: bad ? "linear" : "cubic-bezier(0.34, 1.56, 0.64, 1)" },
  buttons: { delay: 700, stagger: bad ? 250 : 120, duration: 400, easing: bad ? "linear" : "ease-out" },
  glow: { duration: 1200, easing: "ease-in-out" },
};
const $ = (s) => document.querySelector(s);
$("[data-role=title]").animate(
  [{ transform: "translateY(-120px)" }, { transform: "translateY(0)" }],
  { duration: spec.title.duration, delay: spec.title.delay, easing: spec.title.easing, fill: "both" },
);
document.querySelectorAll("[data-role=button]").forEach((el, i) => {
  el.animate(
    [{ opacity: 0, transform: "translateY(30px)" }, { opacity: 1, transform: "translateY(0)" }],
    { duration: spec.buttons.duration, delay: spec.buttons.delay + i * spec.buttons.stagger, easing: spec.buttons.easing, fill: "both" },
  );
});
$("[data-role=glow]").animate([{ opacity: 0.35 }, { opacity: 1 }], {
  duration: spec.glow.duration, easing: spec.glow.easing, iterations: Infinity, direction: "alternate",
});
