// Today's scoring and round orders, copied unchanged from the app being replaced, to compare the new rules with.
    function calcScore(bid, tricks, style) {
      const diff = Math.abs(bid - tricks), hit = diff === 0;
      switch (style) {
        case "STANDARD": return hit ? 10 + bid : tricks;
        case "SIMPLE": return hit ? 10 : 0;
        case "HIGH_STAKES": return hit ? 10 + tricks : -diff;
        case "HYBRID": return hit ? 10 + tricks : tricks - diff;
        default: return 0;
      }
    }

    function genRounds(max, mode) {
      const up = Array.from({ length: max }, (_, i) => i + 1);
      const down = Array.from({ length: max - 1 }, (_, i) => max - 1 - i);
      switch (mode) {
        case "MAX_DOWN_UP": return [...up].reverse().concat([1], up.slice(1));
        case "ONE_UP_DOWN": return [...up, ...down];
        case "ONE_UP": return up;
        case "MAX_DOWN": return [...up].reverse();
        case "ONE_UP_MAX_DOWN": return [...up, max, ...down];
        default: return up;
      }
    }

export { calcScore, genRounds };
