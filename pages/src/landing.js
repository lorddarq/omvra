{
  const platform =
    navigator.userAgentData?.platform || navigator.platform || "";
  const mobile =
    navigator.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod|CrOS|Mobile/i.test(navigator.userAgent) ||
    (/^Mac/i.test(platform) && navigator.maxTouchPoints > 1);
  const os = mobile
    ? ""
    : /^Mac/i.test(platform)
      ? "Mac"
      : /^Win/i.test(platform)
        ? "Windows"
        : /^Linux/i.test(platform)
          ? "Linux"
          : "";
  if (os) {
    const button = document.querySelector(".cta");
    button.dataset.os = os;
    button.querySelector(".platform").textContent = "for " + os;
  }
}

const story = document.querySelector("#story"),
  buttons = [...document.querySelectorAll("main aside button")],
  scenes = [...document.querySelectorAll(".scene")];
function replay() {
  window.lightPass?.();
  story.classList.remove("play");
  void story.offsetWidth;
  story.classList.add("play");
}
function select(index) {
  buttons.forEach((b, i) => {
    b.ariaPressed = String(i === index);
    scenes[i].hidden = i !== index;
  });
}
select(0);
const observer = new IntersectionObserver(
  ([entry]) => {
    if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
      replay();
      observer.disconnect();
    }
  },
  { threshold: 0.35 },
);
observer.observe(story);
buttons.forEach(
  (b, i) =>
    (b.onclick = () => {
      observer.disconnect();
      select(i);
      replay();
    }),
);
document.querySelector("#again").onclick = replay;

const why = document.querySelector("#why"),
  grid = why.querySelector(".tiles"),
  choices = why.querySelectorAll("button");
const views = [
  [
    [
      "See the big picture",
      "See how tasks overlap and where your week has room.",
    ],
    [
      "Follow the plan",
      "Work through the launch in order, one step at a time.",
    ],
  ],
  [
    [
      "Keep work in one place",
      "Keep the brief, deadline, and checklist on the task itself.",
    ],
    [
      "Plan the implementation",
      "Turn the brief into specific changes to code and tests.",
    ],
  ],
  [
    [
      "Give your agents work",
      "Choose an agent by role and see what’s already on their plate.",
    ],
    [
      "Break down the task",
      "See each part of the assignment and which one to tackle next.",
    ],
  ],
  [
    [
      "Pick up where you left off",
      "Come back to the last update, see what passed, and find the next step.",
    ],
    [
      "Resume from the last update",
      "Use the last passing test as the starting point for the next one.",
    ],
  ],
  [
    [
      "See what depends on what",
      "See which tasks a delay would affect before you move a deadline.",
    ],
    [
      "Respect dependencies",
      "Wait for the billing API before running the subscription tests.",
    ],
  ],
];
const pic = (name) => '<img alt="" src="ui/img' + name + '.svg">';
const atom =
  '<div aria-hidden="true" class="ld-atom" style="--ld-size:16px;--ld-duration:1450ms"><div class="ld-atom-shell"></div><div class="ld-atom-orbit" style="--ld-atom-tilt:0deg"><div class="ld-atom-spin" style="--ld-step:0"><div class="ld-atom-ring"></div></div></div><div class="ld-atom-orbit" style="--ld-atom-tilt:60deg"><div class="ld-atom-spin" style="--ld-step:1"><div class="ld-atom-ring"></div></div></div><div class="ld-atom-orbit" style="--ld-atom-tilt:120deg"><div class="ld-atom-spin" style="--ld-step:2"><div class="ld-atom-ring"></div></div></div></div>';
const bolt = pic("IconUrgent1"),
  task = pic("Frame"),
  nameOfTask = "Build billing API";
function paper(sub, lines, checked = 0) {
  return (
    '<div class="sheet"><b>' +
    task +
    nameOfTask +
    "<em>Edit</em></b><section>" +
    sub +
    "</section>" +
    lines
      .map(
        (l, i) =>
          '<div style="--t:' +
          ((checked === 1 && lines.length === 2 ? 0.55 : 0.14) + i * 0.075) +
          's" class="line ' +
          (i < checked ? "checked" : "") +
          '">' +
          l +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
const dialog = document.querySelector(".scene.session");
const flowDialog = document.querySelector(".flow .session");
flowDialog.innerHTML = dialog.innerHTML;
for (const slot of document.querySelectorAll(".sessionSpinner"))
  slot.outerHTML = atom;
function agentDrawings() {
  const timed = (lines, kind, delay) =>
    lines
      .map(
        (l, i) =>
          '<div class="' +
          kind +
          '" style="--at:' +
          delay[i] +
          's">' +
          l +
          "</div>",
      )
      .join("");
  const file = (label) => '<div class="filehead">' + task + label + "</div>";
  return [
    `<div class="artbox route">
  <div><i><img alt="" src="ui/7631imgGroup.svg"></i><div class="strip ghost">${pic("IconUrgent1")}Read plan definitions</div></div>
  <div class="current"><i>02</i><div class="strip active">${bolt}${nameOfTask} ${atom}</div></div>
  <div><i>03</i><div class="strip ghost">${pic("IconHigh")}Test both billing cycles</div></div>
 </div>`,
    `<div class="artbox plan"><div class="paper">${file("implementation.md")}
 ${timed(["<b>plans.ts</b>Map monthly and annual IDs", "<b>billing.ts</b>Calculate the next renewal", "<b>billing.test.ts</b>Verify both schedules"], "action", [0.15, 0.62, 1.12])}</div></div>`,
    `<div class="artbox"><div class="tree"><b>${bolt}Build billing API</b>
 ${timed(
   [
     "Confirm plan IDs",
     "Add monthly renewals",
     "Add annual renewals",
     "Handle failed payments",
     "Test both billing cycles",
   ].map((x) => "<i></i>" + x),
   "branch",
   [0.08, 0.32, 0.55, 0.78, 1.01],
 )}</div></div>`,
    `<div class="artbox"><div class="handoff"><b>Last update · Igor</b>Monthly renewals pass. Annual is next.</div>
 <div class="editor">${file("billing.test.ts")}<pre>  testRenewal("monthly", 1);
<span class="added">+ testRenewal("annual", 12);</span></pre></div></div>`,
    `<div class="artbox"><div class="terminal" data-node-id="22:2"><b>Terminal</b><img alt="" src="ui/terminal-copy.svg">
 <div class="console">${timed(["<i>$</i> npm run test:subscriptions", '<span class="pending">… Waiting for billing API</span>', "<i>✓</i> Billing API ready", "→ Running subscription tests", '✓ Both billing cycles passed<span class="cursor"></span>'], "output", [0, 0.75, 1.87, 2.24, 2.98])}</div></div></div>`,
  ];
}
function drawings(agent) {
  if (agent) return agentDrawings();
  const team = [
    ["Rupert", "Marketing", 19],
    ["Igor", "Architect", 13],
    ["Jeremy", "Product manager", 10],
  ];
  const paths = [
    [16, 234, 42, "M0 0 H29 Q38 0 38 9 V31 Q38 40 47 40 H111"],
    [17, 220, 109, "M0 0 H36 Q42 0 42 -6 V-11 Q42 -17 48 -17 H125"],
    [15, 220, 118, "M0 0 H49 Q57 0 57 8 V49 Q57 57 65 57 H168"],
  ];
  return [
    '<div class="artbox calendar" data-node-id="1:4179">' +
      [
        "Define billing plans",
        nameOfTask,
        "Build billing settings",
        "Test subscriptions",
        "Launch",
      ]
        .map(
          (l, i) =>
            '<div class="strip ' +
            (i === 1 || i === 2 ? "active" : "ghost") +
            '" style="--t:' +
            (0.05 + i * 0.13) +
            's">' +
            pic(i === 2 ? "IconHigh" : "IconUrgent1") +
            l +
            "</div>",
        )
        .join("") +
      "</div>",
    '<div class="artbox brief">' +
      paper(
        "Due Wednesday · Igor",
        ["Define plan IDs", "Add monthly billing", "Add annual billing"],
        1,
      ) +
      "</div>",
    '<div class="artbox people"><div class=ticket>' +
      bolt +
      nameOfTask +
      "</div>" +
      team
        .map(
          ([n, r, c], i) =>
            "<div class=person>" +
            (i
              ? pic("Frame2")
              : "<div class=brandcrop>" + pic("ChatGptLogoLogo") + "</div>") +
            "<div><b>" +
            n +
            "</b><small>" +
            r +
            "</small></div>" +
            (i === 1
              ? "<div class=working title=Working>" + atom + "</div>"
              : "") +
            '<i class="' +
            (i === 1 ? "count" : "") +
            '">' +
            (i === 1 ? "" : c + " tasks") +
            "</i></div>",
        )
        .join("") +
      "</div>",
    '<div class="artbox papers">' +
      paper(
        "Checklist",
        ["Define plan IDs", "Add monthly billing", "Add annual billing"],
        1,
      ) +
      paper(
        "Latest update · Igor",
        ["Monthly plan passed", "Test annual billing"],
        1,
      ) +
      "</div>",
    '<div class="artbox map" data-node-id="1:4432"><div class=graph>' +
      paths
        .map(
          ([id, x, y, d], i) =>
            '<div class=linkline style="left:' +
            x +
            "px;top:" +
            y +
            "px;--t:" +
            (0.22 + i * 0.68) +
            "s;--route:path(&quot;" +
            d +
            '&quot;)">' +
            pic("Vector" + id) +
            "<i></i></div>",
        )
        .join("") +
      [
        "Define billing plans",
        "Implement billing API",
        "Build billing settings",
        "Test subscriptions",
      ]
        .map((t, i) => '<div class="step n' + i + '">' + t + "</div>")
        .join("") +
      "</div></div>",
  ];
}
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
reduced.addEventListener("change", (e) => {
  if (e.matches) {
    for (const tile of grid.children) tile.classList.remove("run");
    why.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }
});
function run(tile) {
  if (
    reduced.matches ||
    tile
      .getAnimations({ subtree: true })
      .some(
        (a) =>
          a.playState === "running" &&
          a instanceof CSSAnimation &&
          a.animationName !== "ld-atom-rotate",
      )
  )
    return;
  tile.classList.remove("run");
  void tile.offsetWidth;
  tile.classList.add("run");
  if (tile.querySelector(".people")) spark();
}
const touchStory = new IntersectionObserver(
  (entries) => {
    for (const e of entries)
      if (e.intersectionRatio >= 0.65) {
        if (
          matchMedia("(hover:none)").matches ||
          e.target === grid.firstElementChild
        )
          run(e.target);
        touchStory.unobserve(e.target);
      }
  },
  { threshold: 0.65 },
);
function perspective(index) {
  const agent = Boolean(index);
  choices.forEach((b, i) => (b.ariaPressed = String(i === index)));
  why.classList.toggle("agent", agent);
  drawings(agent).forEach((drawing, i) => {
    const [title, copy] = views[i][index];
    let el = grid.children[i];
    if (!el) {
      el = document.createElement("article");
      el.className = "tile";
      el.dataset.illustration = "";
      grid.append(el);
      el.onpointerenter = (e) => {
        if (e.pointerType === "mouse") run(el);
      };

      el.onclick = () => run(el);
    }
    el.classList.remove("run");
    if (!el.children.length)
      el.innerHTML =
        '<h3></h3><p></p><div aria-hidden="true"></div><button class=rerun></button>';
    const [heading, body, art, trigger] = el.children;
    heading.textContent = title;
    body.textContent = copy;
    trigger.setAttribute("aria-label", "Replay " + title.toLowerCase());
    art.innerHTML = drawing;
    if (!agent && i === 2) art.querySelector(".people").append(pixels);
    touchStory.observe(el);
  });
}
choices.forEach(
  (b, i) =>
    (b.onclick = (e) => {
      if (b.ariaPressed === "true") return;
      perspective(i);
      if (location.hash === "#agent" || location.hash === "#why")
        history.replaceState(null, "", i ? "#agent" : "#why");
      if (!e.detail || reduced.matches) return;
      why.classList.remove("sweep");
      void why.offsetWidth;
      why.classList.add("sweep");
      spark();
      for (const el of grid.querySelectorAll("h3,p")) {
        el.getAnimations().forEach((a) => a.cancel());
        el.animate(
          [
            { opacity: 0.32, transform: "translateY(4px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 225, easing: "cubic-bezier(.23,1,.32,1)" },
        );
      }
    }),
);
// Pixel card, with a finite travelling spotlight aligned to the handoff.
const pixels = document.createElement("canvas");
const ctx = pixels.getContext("2d");
let pulse = 0;
function openPerspective() {
  perspective(location.hash === "#agent" ? 1 : 0);
}
openPerspective();
window.addEventListener("hashchange", openPerspective);
function spark() {
  cancelAnimationFrame(pulse);
  const people = pixels.parentElement;
  if (!people?.isConnected) return;
  if (
    !ctx ||
    reduced.matches ||
    people.getBoundingClientRect().top > innerHeight
  )
    return;
  const w = people.clientWidth,
    h = people.clientHeight,
    agent = why.classList.contains("agent");
  pixels.width = w * 2;
  pixels.height = h * 2;
  ctx.scale(2, 2);
  const start = performance.now();
  function draw(now) {
    const progress = Math.min(1, (now - start) / 1860);
    ctx.clearRect(0, 0, w, h);
    if (progress >= 1 || reduced.matches || document.hidden) return;
    const spread = progress * w * 0.83,
      cy = agent ? 40 : 109;
    for (let y = 3; y < h; y += 7)
      for (let x = 3; x < w; x += 7) {
        const distance = Math.hypot(x - w / 2, y - cy);
        const light = Math.max(0, 1 - Math.abs(distance - spread) / 68) ** 2;
        if (!light) continue;
        const size =
          light * (2.5 + 1.6 * Math.sin(x * 5 + y * 3 + progress * 9));
        ctx.fillStyle = agent ? "#7459d8" : "#e45a24";
        ctx.globalAlpha = light * 0.84;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    pulse = requestAnimationFrame(draw);
  }
  pulse = requestAnimationFrame(draw);
}

(() => {
  const canvas = document.querySelector("#halo"),
    stage = canvas.parentElement;
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return;
  try {
    const VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
    // Adapted from Halo drift with tunnel vision, with a Gradient dots hex grid.
    const FIELD = `
precision highp float;
uniform vec2 uRes; uniform float uPhase, uZoom;
uniform vec3 uShadow, uHalo, uTint, uCool, uWarm;
float g(float x){ return exp(-x*x); }
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c)*v; }
void main(){
  vec2 s = gl_FragCoord.xy/uRes*2.0 - 1.0;            // field is square; the view crops it
  vec2 p = s*vec2(1.38,1.04)/uZoom;
  float ph = uPhase;                                    // 0..2π, so everything loops seamlessly
  // gentle looping domain warp keeps the shapes organic
  p += 0.14*vec2(sin(p.y*1.9 + ph), cos(p.x*1.6 - ph));
  p += 0.05*vec2(sin(p.y*4.1 - 2.0*ph), sin(p.x*3.7 + ph));

  vec3 col = uShadow;

  // 1. the halo: a big soft glow drifting on an ellipse, with a white core
  vec2 hc = vec2(0.55*cos(ph), 0.45*sin(ph + 0.6));
  float hd = length((p - hc)*vec2(1.0, 0.8));
  float halo = g(hd/0.62);
  col += uTint*halo*0.62 + uHalo*g(hd/0.36)*0.72;

  // 2. a glass rim around the halo: warm just outside, cool just inside (the chromatic edge)
  float R = 0.78 + 0.08*sin(2.0*ph);
  float arcMask = smoothstep(-0.2, 0.7, dot(normalize(p - hc + 1e-4), vec2(cos(ph*1.0 + 2.2), sin(ph*1.0 + 2.2))));
  col += uWarm*g((hd - R - 0.08)/0.17)*0.42*arcMask;
  col += uCool*g((hd - R + 0.1)/0.2)*0.45*arcMask;
  col += uHalo*g((hd - R)/0.08)*0.12*arcMask;

  // 3. a cool passage: a long band sweeping across, rotating slowly
  vec2 bp = rot(p - vec2(-0.5*cos(ph + 1.3), 0.35*sin(ph)), 0.6 + 0.35*sin(ph));
  col += uCool*g(bp.y/0.3)*g(bp.x/1.2)*0.6;

  // 4. a warm passage on the opposite beat
  vec2 wp = rot(p - vec2(0.45*cos(ph + 3.6), -0.5*sin(ph + 0.9)), -0.9 + 0.3*cos(ph));
  col += uWarm*g(wp.y/0.24)*g(wp.x/0.9)*0.32;

  // 5. a broad tint wash so the darks never go dead
  col += uTint*g(length(p - vec2(-0.3*sin(ph), 0.6*cos(ph)))/1.1)*0.22;

  // Grade the light on white paper. Stagger the alternate rows of the dot field.
  vec2 grid = gl_FragCoord.xy / vec2(6.,5.196);
  grid.x += mod(floor(grid.y),2.)*.5;
  float dotMask = 1.-smoothstep(.055,.175,length(fract(grid)-.5));
  float energy = clamp(length(col)*.68,0.,1.);
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  vec3 paper = vec3(.98,.985,1.) - col*.68 + .26*col.bgr;
  paper = mix(paper,vec3(1.),min(.78,halo*.88));
  paper -= dotMask*(.035+.16*energy)+grain*.025;
  gl_FragColor = vec4(paper,1.);
}`;
    function sh(t, s) {
      const o = gl.createShader(t);
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(o));
      return o;
    }
    function program(fs) {
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, "p");
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(p));
      return p;
    }
    const prog = program(FIELD);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(prog);
    const loc = (name) => gl.getUniformLocation(prog, name);
    gl.uniform2f(loc("uRes"), canvas.width, canvas.height);
    gl.uniform1f(loc("uZoom"), 1.03);
    gl.uniform3f(loc("uShadow"), 0.025, 0.018, 0.015);
    gl.uniform3f(loc("uHalo"), 1, 1, 1);
    gl.uniform3f(loc("uTint"), 0.22, 0.7, 0.06);
    gl.uniform3f(loc("uCool"), 0.12, 0.66, 1);
    gl.uniform3f(loc("uWarm"), 1, 0.52, 0.04);
    const phase = loc("uPhase");
    let current = 1.48,
      frame = 0,
      visible = false;
    function paint() {
      gl.uniform1f(phase, current);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function lightPass() {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden || reduced.matches || gl.isContextLost())
        return;
      const start = performance.now(),
        from = current;
      let last = 0;
      function drift(now) {
        if (now - last > 32) {
          last = now;
          const t = Math.min(1, (now - start) / 4500);
          current = from + 1.68 * (1 - (1 - t) ** 2);
          paint();
          if (t === 1) return;
        }
        frame = requestAnimationFrame(drift);
      }
      frame = requestAnimationFrame(drift);
    }
    paint();
    canvas.classList.add("ready");
    stage.classList.add("lit");
    window.lightPass = lightPass;
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lightPass();
    }).observe(stage);
    document.addEventListener("visibilitychange", lightPass);
    reduced.addEventListener("change", lightPass);
    canvas.addEventListener("webglcontextlost", () => {
      cancelAnimationFrame(frame);
      canvas.classList.remove("ready");
      stage.classList.remove("lit");
    });
  } catch (error) {
    console.warn("Using static Omvra artwork", error);
  }
})();

const compactSession = document
  .querySelector("#demo .flow > .session")
  .cloneNode(true);
document.querySelector(".rest-task").append(compactSession);
document
  .querySelector(".rest-review")
  .append(document.querySelector("#demo .review").cloneNode(true));
const providerButtons = document.querySelectorAll(".provider-options button");
const mcpCommand = document.querySelector("#mcp-command");
const commandLabel = document.querySelector('label[for="mcp-command"]');
const copyMcp = document.querySelector("#copy-mcp-command");
const mcpUrl = "http://127.0.0.1:3456/mcp";
let copyReset;
function setCopyState(copied = false) {
  copyMcp.toggleAttribute("data-copied", copied);
  copyMcp.title = copied ? "Copied" : "Copy MCP command";
  copyMcp.setAttribute("aria-label", copyMcp.title);
}
function showProvider(provider) {
  providerButtons.forEach((option) =>
    option.setAttribute(
      "aria-pressed",
      String(option.dataset.provider === provider),
    ),
  );
  document.querySelector(".provider-status b").textContent = provider;
  commandLabel.textContent = "Add Omvra MCP to " + provider;
  mcpCommand.value =
    provider === "Codex"
      ? "codex mcp add omvra --url " +
        mcpUrl +
        " --bearer-token-env-var OMVRA_MCP_TOKEN"
      : "claude mcp add --transport http omvra " +
        mcpUrl +
        ' --header "Authorization: Bearer $OMVRA_MCP_TOKEN"';
  mcpCommand.scrollLeft = 0;
  clearTimeout(copyReset);
  setCopyState();
}
providerButtons.forEach((button) =>
  button.addEventListener("click", () => showProvider(button.dataset.provider)),
);
showProvider("Codex");
copyMcp.addEventListener("click", async () => {
  const command = mcpCommand.value;
  try {
    await navigator.clipboard.writeText(command);
  } catch {
    mcpCommand.select();
    if (!document.execCommand("copy")) {
      copyMcp.title = "Command selected. Press Ctrl/Cmd+C to copy.";
      return;
    }
    copyMcp.focus();
  }
  if (mcpCommand.value !== command) return;
  setCopyState(true);
  clearTimeout(copyReset);
  copyReset = setTimeout(setCopyState, 1600);
});
const cubeDemo = document.querySelector(".cube-demo");
const cubeTag = cubeDemo.querySelector(".cube-user");
const cubes = [...cubeDemo.querySelectorAll(".workspace-cube")];
// Shared SVG filters adapted from Pixel FX.
{
  const NS = "http://www.w3.org/2000/svg";
  // Bayer threshold matrices, built recursively: M(2n) from M(n).
  function bayer(n) {
    let m = [[0]];
    while (m.length < n) {
      const s = m.length,
        out = [];
      for (let y = 0; y < s * 2; y++) {
        out[y] = [];
        for (let x = 0; x < s * 2; x++) {
          const q = [0, 2, 3, 1][(y >= s) * 2 + (x >= s)];
          out[y][x] = 4 * m[y % s][x % s] + q;
        }
      }
      m = out;
    }
    return m;
  }
  // The matrix as an SVG image: one grey cell per threshold, each `size` px wide,
  // so the dither aligns with the blocks.
  function bayerURI(n, size) {
    const m = bayer(n),
      cells = [];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = Math.round(((m[y][x] + 0.5) / (n * n)) * 255);
        cells.push(
          `<rect x="${x * size}" y="${y * size}" width="${size}" height="${size}" fill="rgb(${v},${v},${v})"/>`,
        );
      }
    return svgURI(n * size, n * size, cells.join(""));
  }
  function maskURI(size, gap, round) {
    const s = Math.max(1, size - gap),
      o = (size - s) / 2,
      r = round ? s / 2 : 0;
    return svgURI(
      size,
      size,
      `<rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${r}" fill="#fff"/>`,
    );
  }
  const svgURI = (w, h, body) =>
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="${NS}" width="${w}" height="${h}" shape-rendering="crispEdges">${body}</svg>`,
    );

  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  {
    const S = 9;
    const filter = el(
      "filter",
      { id: "pixel-" + S, "color-interpolation-filters": "sRGB" },
      document.getElementById("cube-filters"),
    );
    const mid = Math.floor(S / 2);
    // 1. Mosaic: sample one pixel per block, then spread it over the block.
    el(
      "feFlood",
      {
        x: mid,
        y: mid,
        width: 1,
        height: 1,
        "flood-color": "#fff",
        result: "dot",
      },
      filter,
    );
    el(
      "feComposite",
      { in: "dot", in2: "dot", width: S, height: S, result: "cell" },
      filter,
    );
    el("feTile", { in: "cell", result: "grid" }, filter);
    el(
      "feComposite",
      { in: "SourceGraphic", in2: "grid", operator: "in", result: "picks" },
      filter,
    );
    el(
      "feMorphology",
      {
        in: "picks",
        operator: "dilate",
        radius: Math.max(0, Math.floor(S / 2)),
        result: "mosaic",
      },
      filter,
    );
    const n = 4,
      strength = 1.5,
      tones = 3;
    const k = strength / tones;
    el(
      "feImage",
      {
        href: bayerURI(n, S),
        x: 0,
        y: 0,
        width: n * S,
        height: n * S,
        result: "tile",
      },
      filter,
    );
    el("feTile", { in: "tile", result: "bayer" }, filter);
    el(
      "feComposite",
      {
        in: "mosaic",
        in2: "bayer",
        operator: "arithmetic",
        k2: 1,
        k3: k,
        k4: -k / 2,
        result: "dithered",
      },
      filter,
    );
    const poster = el(
      "feComponentTransfer",
      { in: "dithered", result: "poster" },
      filter,
    );
    for (const channel of "RGB")
      el(
        "feFunc" + channel,
        { type: "discrete", tableValues: ".37 .66 .89" },
        poster,
      );
    el("feFuncA", { type: "discrete", tableValues: "0 1" }, poster);
    el(
      "feImage",
      {
        href: maskURI(S, 0.5, false),
        x: 0,
        y: 0,
        width: S,
        height: S,
        result: "gap",
      },
      filter,
    );
    el("feTile", { in: "gap", result: "mask" }, filter);
    el(
      "feComposite",
      { in: "poster", in2: "mask", operator: "in", result: "pixels" },
      filter,
    );
  }
}
const pixelReveals = new Map();
function revealCube(active, event) {
  for (const cube of cubes) {
    const selected = cube === active;
    if (cube.getAttribute("aria-pressed") === String(selected)) continue;
    cube.setAttribute("aria-pressed", String(selected));
    pixelReveals.get(cube)(selected, event);
  }
}
for (const cube of cubes) {
  // Animate the artwork independently of the stationary pointer target.
  const faces = document.createElement("span");
  faces.className = "cube-faces";
  const original = cube.querySelector("svg");
  const sharp = original.cloneNode(true);
  sharp.classList.add("cube-sharp");
  faces.append(original, sharp);
  cube.append(faces);

  // Grow squares from the entry point. Keep their delays on quick reversals.
  let frame,
    progress = 0,
    cells = [];
  pixelReveals.set(cube, (show, event) => {
    cancelAnimationFrame(frame);
    const target = Number(show);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      progress = target;
      sharp.style.clipPath = "";
      return;
    }
    const rect = cube.getBoundingClientRect();
    const step = (rect.width * 9) / 116;
    if (!progress || !cells.length) {
      const ox = event ? event.clientX - rect.left : rect.width / 2;
      const oy = event ? event.clientY - rect.top : rect.height / 2;
      cells = [];
      for (let x = step / 2; x < rect.width + step / 2; x += step)
        for (let y = step / 2; y < rect.height + step / 2; y += step)
          cells.push({
            x,
            y,
            delay:
              (Math.hypot(x - ox, y - oy) / rect.width) * 0.42 +
              Math.random() * 0.16,
          });
    }
    const start = performance.now(),
      from = progress;
    function draw(now) {
      const elapsed = Math.max(0, now - start);
      progress = show
        ? Math.min(1, from + elapsed / 320)
        : Math.max(0, from - elapsed / 380);
      if (progress === target) {
        sharp.style.clipPath = "";
        return;
      }
      let path = "M0 0";
      for (const { x, y, delay } of cells) {
        if (progress <= delay) continue;
        const size = (step + 0.4) * Math.min(1, (progress - delay) / 0.25);
        path += `M${x - size / 2} ${y - size / 2}h${size}v${size}h-${size}Z`;
      }
      sharp.style.clipPath = `path("${path}")`;
      frame = requestAnimationFrame(draw);
    }
    draw(start);
  });
  cube.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") revealCube(cube, event);
  });
  cube.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && cube.matches('[aria-pressed="true"]'))
      revealCube(null);
  });
  cube.addEventListener("focus", () => {
    if (cube.matches(":focus-visible")) revealCube(cube);
  });
  cube.addEventListener("blur", () => {
    if (cube.matches('[aria-pressed="true"]')) revealCube(null);
  });
  cube.addEventListener("click", (event) => {
    if (event.pointerType !== "mouse")
      revealCube(cube.matches('[aria-pressed="true"]') ? null : cube);
  });
}
cubeDemo.addEventListener("pointermove", (event) => {
  cubeTag.hidden =
    event.pointerType !== "mouse" || !event.target.closest(".workspace-cube");
  if (cubeTag.hidden) return;
  const rect = cubeDemo.getBoundingClientRect();
  cubeDemo.style.setProperty("--cursor-x", event.clientX - rect.left + "px");
  cubeDemo.style.setProperty("--cursor-y", event.clientY - rect.top + "px");
});
cubeDemo.addEventListener("pointerleave", () => {
  cubeTag.hidden = true;
});
const restObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("rest-motion");
      restObserver.unobserve(entry.target);
    }
  },
  { threshold: 0.35 },
);
document
  .querySelectorAll(".rest-art")
  .forEach((figure) => restObserver.observe(figure));
document
  .querySelectorAll(".rest-download")
  .forEach((slot) =>
    slot.append(document.querySelector(".cta").cloneNode(true)),
  );
