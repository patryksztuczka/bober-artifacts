import { Clock, Effect, Stream } from "effect";
import { Atom } from "effect/reactivity";

const SECOND = 1000;

export const secondsLeft = (seconds: number) =>
  Stream.unwrap(
    Effect.map(Clock.currentTimeMillis, (start) =>
      Stream.tick("1 second").pipe(
        Stream.mapEffect(() => Clock.currentTimeMillis),
        Stream.map((now) => Math.max(0, Math.ceil(seconds - (now - start) / SECOND))),
        Stream.takeUntil((left) => left === 0),
      ),
    ),
  );

export const countdown = Atom.family((seconds: number) => Atom.make(secondsLeft(seconds)));
