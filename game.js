"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 580;
  const FRAME_INTERVAL = 1000 / 24;
  const ROD_X = [350, 480, 610];
  const ROD_LABELS = ["HUNDREDS", "TENS", "ONES"];
  const canvas = document.getElementById("game-canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  const scoreElement = document.getElementById("score");
  const streakElement = document.getElementById("streak");
  const roundElement = document.getElementById("round");
  const liveStatus = document.getElementById("live-status");
  const checkButton = document.getElementById("check-answer");
  const newRoundButton = document.getElementById("new-round");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const particles = Array.from({ length: 48 }, (_, index) => ({
    x: (index * 197 + 37) % WIDTH,
    y: (index * 113 + 61) % HEIGHT,
    radius: index % 8 === 0 ? 1.8 : 0.8 + (index % 3) * 0.25,
    phase: index * 1.73,
    speed: 5 + (index % 7) * 2,
    drift: 3 + (index % 5) * 2
  }));
  let lastFrameTime = 0;

  const state = {
    answer: 0,
    digits: [0, 0, 0],
    selectedRod: 2,
    score: 0,
    streak: 0,
    round: 0,
    result: "playing",
    equation: ""
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function resizeCanvas() {
    draw();
  }

  function startRound() {
    const first = Math.floor(Math.random() * 80) + 10;
    const second = Math.floor(Math.random() * 80) + 10;
    const subtract = Math.random() < 0.35;

    if (subtract) {
      state.answer = Math.abs(first - second);
      state.equation = `${Math.max(first, second)} − ${Math.min(first, second)}`;
    } else {
      state.answer = first + second;
      state.equation = `${first} + ${second}`;
    }

    state.digits = [0, 0, 0];
    state.selectedRod = 2;
    state.result = "playing";
    state.round += 1;
    roundElement.textContent = String(state.round).padStart(2, "0");
    liveStatus.textContent = `Round ${state.round}. Solve ${state.equation}. Set the abacus and check your answer.`;
    draw();
    canvas.focus({ preventScroll: true });
  }

  function setDigit(rod, amount) {
    if (state.result === "correct") return;
    state.selectedRod = rod;
    state.digits[rod] = (state.digits[rod] + amount + 10) % 10;
    draw();
  }

  function currentValue() {
    return state.digits[0] * 100 + state.digits[1] * 10 + state.digits[2];
  }

  function checkAnswer() {
    if (state.result === "correct") {
      startRound();
      return;
    }

    if (currentValue() === state.answer) {
      state.result = "correct";
      state.score += 100 + Math.min(state.streak, 10) * 10;
      state.streak += 1;
      scoreElement.textContent = String(state.score);
      streakElement.textContent = String(state.streak);
      liveStatus.textContent = `Correct! ${state.answer} is right. Your score is ${state.score}.`;
    } else {
      state.result = "incorrect";
      state.streak = 0;
      streakElement.textContent = "0";
      liveStatus.textContent = `Not quite. Your abacus shows ${currentValue()}. Adjust the beads and try again.`;
    }
    draw();
  }

  function roundedRect(x, y, width, height, radius) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  }

  function drawText(text, x, y, font, color, align) {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align || "center";
    context.textBaseline = "middle";
    context.fillText(text, x, y);
  }

  function drawBead(x, y, active, selected) {
    const gradient = context.createLinearGradient(x - 21, y - 10, x + 17, y + 13);
    if (active) {
      gradient.addColorStop(0, selected ? "#ffd384" : "#f6c26c");
      gradient.addColorStop(0.52, selected ? "#d9973e" : "#cd8d37");
      gradient.addColorStop(1, "#8c5425");
    } else {
      gradient.addColorStop(0, "#857051");
      gradient.addColorStop(0.5, "#554634");
      gradient.addColorStop(1, "#342b21");
    }

    context.save();
    if (active && selected) {
      context.shadowColor = "rgba(231, 164, 67, 0.5)";
      context.shadowBlur = 13;
    }
    roundedRect(x - 19, y - 9, 38, 18, 8);
    context.fillStyle = gradient;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = active ? "rgba(255, 224, 169, 0.42)" : "rgba(226, 205, 166, 0.11)";
    context.lineWidth = 1;
    context.stroke();
    context.beginPath();
    context.moveTo(x - 10, y - 4);
    context.quadraticCurveTo(x, y - 7, x + 10, y - 4);
    context.strokeStyle = active ? "rgba(255, 244, 215, 0.28)" : "rgba(255, 255, 255, 0.05)";
    context.stroke();
    context.restore();
  }

  function drawCavernBackdrop() {
    const stone = context.createLinearGradient(0, 0, 0, HEIGHT);
    stone.addColorStop(0, "#17110e");
    stone.addColorStop(0.52, "#211810");
    stone.addColorStop(1, "#100e0c");
    context.fillStyle = stone;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    const amberGlow = context.createRadialGradient(480, 316, 12, 480, 316, 430);
    amberGlow.addColorStop(0, "rgba(151, 87, 30, 0.19)");
    amberGlow.addColorStop(0.56, "rgba(99, 53, 20, 0.1)");
    amberGlow.addColorStop(1, "rgba(21, 14, 10, 0)");
    context.fillStyle = amberGlow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    context.save();
    context.globalAlpha = 0.9;
    const walls = context.createLinearGradient(0, 0, WIDTH, 0);
    walls.addColorStop(0, "#0e0c0b");
    walls.addColorStop(0.14, "#251a12");
    walls.addColorStop(0.5, "rgba(50, 31, 17, 0.12)");
    walls.addColorStop(0.86, "#241911");
    walls.addColorStop(1, "#0d0b0a");
    context.fillStyle = walls;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(120, 0);
    context.bezierCurveTo(95, 57, 145, 105, 117, 164);
    context.bezierCurveTo(95, 222, 146, 268, 116, 324);
    context.bezierCurveTo(91, 379, 130, 437, 107, 488);
    context.lineTo(0, 530);
    context.closePath();
    context.moveTo(WIDTH, 0);
    context.lineTo(840, 0);
    context.bezierCurveTo(861, 59, 813, 114, 845, 171);
    context.bezierCurveTo(872, 231, 821, 280, 850, 341);
    context.bezierCurveTo(876, 397, 832, 451, 856, 507);
    context.lineTo(WIDTH, 542);
    context.closePath();
    context.fill("evenodd");

    const ceiling = context.createLinearGradient(0, 0, 0, 105);
    ceiling.addColorStop(0, "#0d0b0a");
    ceiling.addColorStop(1, "rgba(29, 19, 13, 0)");
    context.fillStyle = ceiling;
    context.fillRect(0, 0, WIDTH, 108);

    const floor = context.createLinearGradient(0, 475, 0, HEIGHT);
    floor.addColorStop(0, "rgba(28, 19, 13, 0)");
    floor.addColorStop(1, "#100d0b");
    context.fillStyle = floor;
    context.fillRect(0, 468, WIDTH, 112);

    const stalactites = [
      [174, 0, 25, 45], [252, 0, 17, 32], [704, 0, 22, 38], [786, 0, 30, 53],
      [877, 0, 23, 42], [58, 0, 16, 29]
    ];
    stalactites.forEach(([x, y, width, length], index) => {
      context.beginPath();
      context.moveTo(x - width, y);
      context.lineTo(x + width, y);
      context.lineTo(x + width * 0.45, y + length * 0.62);
      context.quadraticCurveTo(x, y + length, x - width * 0.4, y + length * 0.7);
      context.closePath();
      context.fillStyle = index % 2 ? "#20170f" : "#1a130f";
      context.fill();
      context.beginPath();
      context.moveTo(x - width * 0.46, y + 3);
      context.lineTo(x, y + length * 0.76);
      context.strokeStyle = "rgba(173, 112, 52, 0.17)";
      context.lineWidth = 1;
      context.stroke();
    });

    const veins = [
      [[7, 136], [34, 155], [19, 187], [52, 205]],
      [[950, 116], [921, 146], [942, 181], [908, 208]],
      [[8, 398], [39, 379], [24, 350], [50, 331]],
      [[951, 397], [921, 373], [941, 344], [909, 320]],
      [[107, 538], [138, 520], [153, 540], [181, 521]],
      [[854, 536], [823, 515], [798, 539], [779, 521]]
    ];
    veins.forEach((points, index) => {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      context.lineTo(points[1][0], points[1][1]);
      context.lineTo(points[2][0], points[2][1]);
      context.lineTo(points[3][0], points[3][1]);
      context.strokeStyle = index < 4 ? "rgba(238, 158, 55, 0.58)" : "rgba(238, 158, 55, 0.35)";
      context.lineWidth = index < 4 ? 2 : 1.5;
      context.shadowColor = "rgba(222, 132, 38, 0.85)";
      context.shadowBlur = 12;
      context.stroke();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 216, 139, 0.47)";
      context.lineWidth = 0.7;
      context.stroke();
    });

    drawAmberGeode(83, 242, 0.9);
    drawAmberGeode(881, 222, 0.82);
    drawAmmonite(127, 301, 53, 1);
    drawAmmonite(835, 287, 62, -1);
    drawTrilobite(126, 181, 0.78);
    drawTrilobite(841, 407, 0.7);
    drawFernFossil(104, 435, 0.8, 1);
    drawFernFossil(851, 434, 0.82, -1);
    drawCrystalCluster(190, 363, 0.82, 1);
    drawCrystalCluster(770, 359, 0.86, -1);
    drawAncientPlatform();

    for (let i = 0; i < 76; i += 1) {
      const x = (i * 137 + 41) % WIDTH;
      const y = (i * 83 + 29) % HEIGHT;
      const edgeFade = Math.min(x, WIDTH - x) / 210;
      if (edgeFade < 0.8 || i % 5 === 0) {
        context.beginPath();
        context.arc(x, y, i % 9 === 0 ? 1.2 : 0.65, 0, Math.PI * 2);
        context.fillStyle = `rgba(242, 182, 91, ${0.08 + (i % 4) * 0.025})`;
        context.fill();
      }
    }

    context.restore();
    const vignette = context.createRadialGradient(480, 280, 205, 480, 280, 570);
    vignette.addColorStop(0, "rgba(7, 6, 5, 0)");
    vignette.addColorStop(1, "rgba(5, 5, 5, 0.28)");
    context.fillStyle = vignette;
    context.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawAncientPlatform() {
    const stone = context.createLinearGradient(0, 236, 0, 476);
    stone.addColorStop(0, "#65503a");
    stone.addColorStop(0.18, "#43372a");
    stone.addColorStop(0.6, "#30281f");
    stone.addColorStop(1, "#171411");

    [[205, 250, 239, 442], [721, 250, 755, 442]].forEach(([left, top, right, bottom]) => {
      context.save();
      context.beginPath();
      context.moveTo(left + 8, top);
      context.lineTo(right - 5, top + 5);
      context.lineTo(right, bottom - 9);
      context.lineTo(right - 8, bottom);
      context.lineTo(left, bottom - 5);
      context.closePath();
      context.fillStyle = stone;
      context.fill();
      context.strokeStyle = "rgba(227, 184, 122, 0.24)";
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      context.moveTo(left + 4, top + 14);
      context.lineTo(right - 5, top + 17);
      context.moveTo(left + 2, bottom - 13);
      context.lineTo(right - 5, bottom - 16);
      context.strokeStyle = "rgba(237, 191, 122, 0.31)";
      context.stroke();

      context.beginPath();
      context.moveTo(left + 5, top + 34);
      context.lineTo(left + 12, top + 48);
      context.lineTo(left + 7, top + 63);
      context.strokeStyle = "rgba(14, 11, 9, 0.7)";
      context.lineWidth = 2;
      context.stroke();

      context.beginPath();
      context.arc((left + right) / 2, top + 28, 3, 0, Math.PI * 2);
      context.fillStyle = "rgba(239, 189, 113, 0.62)";
      context.shadowColor = "rgba(221, 148, 57, 0.7)";
      context.shadowBlur = 9;
      context.fill();
      context.restore();
    });

    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.62)";
    context.shadowBlur = 19;
    context.beginPath();
    context.moveTo(193, 434);
    context.lineTo(767, 434);
    context.lineTo(750, 456);
    context.lineTo(210, 456);
    context.closePath();
    context.fillStyle = stone;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(242, 194, 123, 0.7)";
    context.lineWidth = 1.5;
    context.stroke();
    context.beginPath();
    context.moveTo(210, 456);
    context.lineTo(750, 456);
    context.lineTo(735, 470);
    context.lineTo(225, 470);
    context.closePath();
    context.fillStyle = "#211b15";
    context.fill();
    context.strokeStyle = "rgba(215, 164, 94, 0.37)";
    context.lineWidth = 1;
    context.stroke();

    for (let x = 245; x <= 715; x += 78) {
      context.beginPath();
      context.moveTo(x, 442);
      context.lineTo(x + 5, 446);
      context.lineTo(x + 2, 451);
      context.strokeStyle = "rgba(26, 19, 13, 0.72)";
      context.lineWidth = 1.5;
      context.stroke();
    }

    context.restore();
  }

  function drawCrystalCluster(x, y, scale, direction) {
    context.save();
    context.translate(x, y);
    context.scale(scale * direction, scale);

    const crystals = [
      { x: -18, height: 39, width: 15 },
      { x: 1, height: 63, width: 19 },
      { x: 22, height: 32, width: 14 }
    ];

    crystals.forEach((crystal, index) => {
      const { x: crystalX, height, width } = crystal;
      context.beginPath();
      context.moveTo(crystalX - width, 15);
      context.lineTo(crystalX - width * 0.64, -height * 0.62);
      context.lineTo(crystalX, -height);
      context.lineTo(crystalX + width * 0.76, -height * 0.52);
      context.lineTo(crystalX + width, 15);
      context.closePath();
      const facet = context.createLinearGradient(crystalX - width, -height / 2, crystalX + width, 0);
      facet.addColorStop(0, "rgba(123, 62, 24, 0.91)");
      facet.addColorStop(0.38, index === 1 ? "rgba(255, 190, 78, 0.96)" : "rgba(219, 140, 46, 0.88)");
      facet.addColorStop(1, "rgba(116, 54, 22, 0.94)");
      context.fillStyle = facet;
      context.shadowColor = "rgba(246, 157, 48, 0.78)";
      context.shadowBlur = index === 1 ? 20 : 13;
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = "rgba(255, 215, 143, 0.73)";
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      context.moveTo(crystalX - width * 0.64, -height * 0.62);
      context.lineTo(crystalX, -height);
      context.lineTo(crystalX + width * 0.12, 9);
      context.closePath();
      context.fillStyle = "rgba(255, 218, 145, 0.33)";
      context.fill();
    });

    context.beginPath();
    context.ellipse(1, 15, 42, 9, 0, 0, Math.PI * 2);
    context.fillStyle = "#31251a";
    context.strokeStyle = "rgba(219, 167, 97, 0.52)";
    context.lineWidth = 1;
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawAtmosphericParticles(time) {
    context.save();
    context.globalCompositeOperation = "lighter";
    particles.forEach((particle) => {
      const x = particle.x + Math.sin(time * 0.00032 + particle.phase) * particle.drift;
      const y = ((particle.y - time * particle.speed / 1000) % HEIGHT + HEIGHT) % HEIGHT;
      const overBoard = x > 215 && x < 745 && y > 205 && y < 474;
      const overPuzzleText = x > 300 && x < 660 && y < 175;
      const overValueText = x > 350 && x < 610 && y > 478;
      if (overBoard || overPuzzleText || overValueText) return;

      const shimmer = 0.45 + (Math.sin(time * 0.0012 + particle.phase) + 1) * 0.25;
      context.globalAlpha = shimmer;
      context.beginPath();
      context.arc(x, y, particle.radius, 0, Math.PI * 2);
      context.fillStyle = particle.radius > 1.5 ? "#ffd78b" : "#eab05b";
      context.shadowColor = "rgba(255, 171, 63, 0.85)";
      context.shadowBlur = particle.radius > 1.5 ? 10 : 5;
      context.fill();

      if (particle.radius > 1.5) {
        context.beginPath();
        context.moveTo(x - 4, y);
        context.lineTo(x + 4, y);
        context.moveTo(x, y - 4);
        context.lineTo(x, y + 4);
        context.strokeStyle = "rgba(255, 219, 157, 0.72)";
        context.lineWidth = 0.7;
        context.stroke();
      }
    });
    context.restore();
  }

  function drawAmberGeode(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.beginPath();
    context.moveTo(-24, -23);
    context.lineTo(-8, -39);
    context.lineTo(14, -32);
    context.lineTo(30, -10);
    context.lineTo(22, 17);
    context.lineTo(2, 34);
    context.lineTo(-20, 23);
    context.lineTo(-34, 3);
    context.closePath();
    const amber = context.createRadialGradient(-4, -10, 2, 0, 0, 42);
    amber.addColorStop(0, "rgba(255, 202, 105, 0.94)");
    amber.addColorStop(0.35, "rgba(228, 145, 44, 0.76)");
    amber.addColorStop(1, "rgba(111, 58, 24, 0.53)");
    context.fillStyle = amber;
    context.shadowColor = "rgba(220, 126, 34, 0.72)";
    context.shadowBlur = 21;
    context.fill();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(255, 220, 151, 0.68)";
    context.lineWidth = 1.2;
    context.stroke();

    [[-9, -15], [6, -6], [-13, 7], [11, 12], [15, -20]].forEach(([px, py], index) => {
      context.beginPath();
      context.arc(px, py, index % 2 ? 2 : 1.4, 0, Math.PI * 2);
      context.fillStyle = "rgba(255, 238, 186, 0.8)";
      context.fill();
    });
    context.restore();
  }

  function drawAmmonite(x, y, radius, direction) {
    context.save();
    context.translate(x, y);
    context.scale(direction, 1);
    context.strokeStyle = "rgba(230, 177, 103, 0.62)";
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, 0, radius, 0.12, Math.PI * 1.82);
    context.stroke();

    context.beginPath();
    for (let angle = 0.3; angle < Math.PI * 1.8; angle += 0.11) {
      const r = 2 + angle * 2.45;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (angle === 0.3) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.strokeStyle = "rgba(246, 198, 120, 0.7)";
    context.lineWidth = 1.4;
    context.stroke();

    for (let angle = 0.22; angle < Math.PI * 1.8; angle += 0.28) {
      const inner = 5 + angle * 1.7;
      const outer = 4 + angle * 2.38;
      context.beginPath();
      context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
      context.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
      context.strokeStyle = "rgba(218, 164, 91, 0.48)";
      context.lineWidth = 0.8;
      context.stroke();
    }
    context.restore();
  }

  function drawTrilobite(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "rgba(173, 120, 64, 0.28)";
    context.strokeStyle = "rgba(245, 194, 118, 0.62)";
    context.lineWidth = 1.3;

    context.beginPath();
    context.ellipse(0, 0, 15, 23, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.ellipse(0, -17, 13, 9, 0, Math.PI, Math.PI * 2);
    context.fill();
    context.stroke();

    for (let segment = 0; segment < 6; segment += 1) {
      const yOffset = -7 + segment * 5;
      const halfWidth = 13 - segment * 1.5;
      context.beginPath();
      context.moveTo(-halfWidth, yOffset);
      context.quadraticCurveTo(0, yOffset + 3, halfWidth, yOffset);
      context.strokeStyle = "rgba(255, 211, 144, 0.59)";
      context.lineWidth = 1;
      context.stroke();

      [-1, 1].forEach((side) => {
        context.beginPath();
        context.moveTo(side * halfWidth, yOffset);
        context.lineTo(side * (halfWidth + 8), yOffset + 5);
        context.strokeStyle = "rgba(232, 178, 107, 0.54)";
        context.stroke();
      });
    }

    context.beginPath();
    context.moveTo(0, -22);
    context.lineTo(0, 22);
    context.strokeStyle = "rgba(255, 225, 168, 0.5)";
    context.stroke();
    context.restore();
  }

  function drawFernFossil(x, y, scale, direction) {
    context.save();
    context.translate(x, y);
    context.scale(scale * direction, scale);
    context.strokeStyle = "rgba(235, 179, 105, 0.57)";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(-34, 23);
    context.bezierCurveTo(-15, 5, 6, -7, 31, -38);
    context.stroke();

    for (let i = 0; i < 7; i += 1) {
      const t = i / 7;
      const px = -29 + t * 52;
      const py = 17 - t * 43;
      const length = 11 + t * 5;
      [-1, 1].forEach((side) => {
        context.beginPath();
        context.moveTo(px, py);
        context.quadraticCurveTo(px - side * length * 0.25, py - length * 0.65,
          px - side * length, py - length * 0.8);
        context.strokeStyle = "rgba(246, 197, 121, 0.53)";
        context.lineWidth = 1;
        context.stroke();
      });
    }
    context.restore();
  }

  function drawAbacus() {
    const beamY = 341;

    context.save();
    context.strokeStyle = "rgba(236, 177, 91, 0.11)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(255, 210);
    context.lineTo(705, 210);
    context.moveTo(255, 458);
    context.lineTo(705, 458);
    context.stroke();

    roundedRect(233, 239, 494, 200, 15);
    context.fillStyle = "rgba(20, 16, 12, 0.88)";
    context.fill();
    context.strokeStyle = "rgba(223, 177, 103, 0.17)";
    context.lineWidth = 1;
    context.stroke();

    const wood = context.createLinearGradient(0, beamY - 12, 0, beamY + 13);
    wood.addColorStop(0, "#d5a25c");
    wood.addColorStop(0.5, "#a46d35");
    wood.addColorStop(1, "#684320");
    roundedRect(245, beamY - 11, 470, 22, 6);
    context.fillStyle = wood;
    context.fill();
    context.strokeStyle = "rgba(255, 223, 167, 0.48)";
    context.stroke();
    context.beginPath();
    context.moveTo(253, beamY - 6);
    context.lineTo(707, beamY - 6);
    context.strokeStyle = "rgba(255, 238, 198, 0.21)";
    context.stroke();

    ROD_X.forEach((x, index) => {
      const selected = index === state.selectedRod && state.result !== "correct";
      const digit = state.digits[index];
      context.beginPath();
      context.moveTo(x, 263);
      context.lineTo(x, 417);
      context.strokeStyle = "rgba(217, 180, 122, 0.38)";
      context.lineWidth = 3;
      context.stroke();
      context.beginPath();
      context.arc(x, 265, 3, 0, Math.PI * 2);
      context.fillStyle = "#987247";
      context.fill();

      drawBead(x, digit >= 5 ? 325 : 285, digit >= 5, selected);
      for (let bead = 0; bead < 4; bead += 1) {
        const active = bead < digit % 5;
        const y = active ? 357 + bead * 17 : 382 + bead * 15;
        drawBead(x, y, active, selected);
      }

      drawText(ROD_LABELS[index], x, 193, "9px 'DM Mono', monospace",
        selected ? "#e5ad5e" : "#8a8072");

      if (selected) {
        context.beginPath();
        context.arc(x, 463, 3, 0, Math.PI * 2);
        context.fillStyle = "#e6a94f";
        context.fill();
      }
    });

    context.restore();
    drawText("CURRENT VALUE", 480, 486, "8px 'DM Mono', monospace", "#82796d");
    drawText(String(currentValue()).padStart(3, "0"), 480, 516,
      "24px 'DM Mono', monospace", state.result === "correct" ? "#f2bd66" : "#eee5d7");
    drawText("Each rod is a place value · one upper bead = 5 · lower beads = 1 each",
      480, 554, "10px 'DM Sans', sans-serif", "#887f73");
  }

  function draw(time) {
    if (!context) return;
    const frameTime = time === undefined ? performance.now() : time;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    drawCavernBackdrop();

    drawText("SOLVE THE EQUATION", 480, 42, "9px 'DM Mono', monospace", "#9d917e");
    drawText(state.equation, 480, 91, "36px 'Playfair Display', Georgia, serif", "#f0e5d2");

    let message = "Set your answer on the abacus below";
    let messageColor = "#b0a596";
    if (state.result === "correct") {
      message = "Beautifully done. Ready for another?";
      messageColor = "#e9b65f";
    } else if (state.result === "incorrect") {
      message = "Not quite. Shift the beads and try again.";
      messageColor = "#dc9a69";
    }
    drawText(message, 480, 139, "11px 'DM Sans', sans-serif", messageColor);

    if (state.result === "correct") {
      drawText(`+${100 + Math.min(state.streak - 1, 10) * 10} POINTS`,
        480, 169, "8px 'DM Mono', monospace", "#d9a353");
    }

    drawAbacus();
    drawAtmosphericParticles(frameTime);
  }

  function animate(time) {
    if (time - lastFrameTime >= FRAME_INTERVAL) {
      draw(time);
      lastFrameTime = time;
    }
    if (!reducedMotion) window.requestAnimationFrame(animate);
  }

  function canvasPoint(event) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * WIDTH / bounds.width,
      y: (event.clientY - bounds.top) * HEIGHT / bounds.height
    };
  }

  canvas.addEventListener("pointerdown", (event) => {
    const point = canvasPoint(event);
    if (point.y < 180 || point.y > 455) return;
    const nearestRod = ROD_X.reduce((closest, x, index) =>
      Math.abs(x - point.x) < Math.abs(ROD_X[closest] - point.x) ? index : closest, 0);
    if (Math.abs(ROD_X[nearestRod] - point.x) > 65) return;

    canvas.focus({ preventScroll: true });
    state.selectedRod = nearestRod;
    if (state.result !== "correct") setDigit(nearestRod, event.shiftKey ? -1 : 1);
    else draw();
  });

  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      state.selectedRod = (state.selectedRod + direction + 3) % 3;
      draw();
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setDigit(state.selectedRod, event.key === "ArrowUp" ? 1 : -1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      checkAnswer();
    }
  });

  checkButton.addEventListener("click", checkAnswer);
  newRoundButton.addEventListener("click", startRound);
  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  startRound();
  if (!reducedMotion) window.requestAnimationFrame(animate);
})();
