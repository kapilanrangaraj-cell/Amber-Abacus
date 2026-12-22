"use strict";

(() => {
  const WIDTH = 960;
  const HEIGHT = 580;
  const ROD_X = [350, 480, 610];
  const ROD_LABELS = ["HUNDREDS", "TENS", "ONES"];
  const canvas = document.getElementById("game-canvas");
  const context = canvas.getContext("2d");
  const scoreElement = document.getElementById("score");
  const streakElement = document.getElementById("streak");
  const roundElement = document.getElementById("round");
  const liveStatus = document.getElementById("live-status");
  const checkButton = document.getElementById("check-answer");
  const newRoundButton = document.getElementById("new-round");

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
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = Math.round(bounds.width * pixelRatio);
    canvas.height = Math.round(bounds.height * pixelRatio);
    context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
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

  function drawAbacus() {
    const beamY = 341;
    const selectedX = ROD_X[state.selectedRod];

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
    context.fillStyle = "#181512";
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

  function draw() {
    if (!context) return;
    context.clearRect(0, 0, WIDTH, HEIGHT);

    const glow = context.createRadialGradient(480, 298, 20, 480, 298, 340);
    glow.addColorStop(0, "rgba(158, 105, 43, 0.11)");
    glow.addColorStop(1, "rgba(158, 105, 43, 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, WIDTH, HEIGHT);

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
})();
