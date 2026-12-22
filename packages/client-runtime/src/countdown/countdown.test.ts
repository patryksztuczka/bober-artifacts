import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Ref, Stream } from "effect";
import { TestClock } from "effect/testing";

import { secondsLeft } from "./countdown.ts";

describe("secondsLeft", () => {
  it.effect("counts down once a second and stops at zero", () =>
    Effect.gen(function* () {
      const seen = yield* Ref.make<ReadonlyArray<number>>([]);

      const counting = yield* secondsLeft(3).pipe(
        Stream.runForEach((left) => Ref.update(seen, (current) => [...current, left])),
        Effect.forkChild,
      );

      yield* TestClock.adjust("2 seconds");
      assert.deepStrictEqual(yield* Ref.get(seen), [3, 2, 1]);

      yield* TestClock.adjust("1 second");
      yield* Fiber.join(counting);
      assert.deepStrictEqual(yield* Ref.get(seen), [3, 2, 1, 0]);
    }),
  );

  it.effect("ends at once when there is nothing to wait for", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* Stream.runCollect(secondsLeft(0)), [0]);
    }),
  );
});
