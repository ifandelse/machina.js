---
"machina": patch
---

An initial state whose `_onEnter` returns another state name now runs that `_onEnter` once. Before, initialization entered the initial state, followed the bounce, and then entered the initial state again from the bounce target: both `_onEnter` hooks ran twice, the target's `_onExit` ran once, and `transitioned` fired four times. This affected every `createFsm` whose initial state bounces, `BehavioralFsm` `transition()` and `reset()` calls that bring a new client into its initial state, and `BehavioralFsm` children whose initial state bounces.
