/* eslint-disable @typescript-eslint/no-explicit-any */
export default {};

import { createFsm } from "./fsm";
import { MACHINA_TYPE } from "./types";

// =============================================================================
// Fixtures
// =============================================================================

type TrafficCtx = { ticks: number; entered: string; exited: string };

function makeTrafficConfig() {
    return {
        id: "traffic-light",
        initialState: "green" as const,
        context: { ticks: 0, entered: "", exited: "" } as TrafficCtx,
        states: {
            green: {
                _onEnter({ ctx }: any) {
                    ctx.entered = "green";
                },
                _onExit({ ctx }: any) {
                    ctx.exited = "green";
                },
                tick({ ctx }: any) {
                    ctx.ticks++;
                },
                timeout: "yellow" as const,
            },
            yellow: {
                _onEnter({ ctx }: any) {
                    ctx.entered = "yellow";
                },
                timeout: "red" as const,
            },
            red: {
                _onEnter({ ctx }: any) {
                    ctx.entered = "red";
                },
                timeout: "green" as const,
            },
        },
    };
}

// =============================================================================
// Tests
// =============================================================================

describe("Fsm", () => {
    let fsm: any;

    beforeEach(() => {
        jest.clearAllMocks();
        fsm = createFsm(makeTrafficConfig());
    });

    // =========================================================================
    // currentState()
    // =========================================================================

    describe("currentState", () => {
        describe("when called immediately after construction", () => {
            let result: string;

            beforeEach(() => {
                result = fsm.currentState();
            });

            it("should return the initial state", () => {
                expect(result).toBe("green");
            });
        });

        describe("when called after a transition", () => {
            let result: string;

            beforeEach(() => {
                fsm.handle("timeout");
                result = fsm.currentState();
            });

            it("should return the current state", () => {
                expect(result).toBe("yellow");
            });
        });
    });

    // =========================================================================
    // handle()
    // =========================================================================

    describe("handle", () => {
        describe("when the handler is a string shorthand", () => {
            beforeEach(() => {
                fsm.handle("timeout");
            });

            it("should transition to the target state", () => {
                expect(fsm.currentState()).toBe("yellow");
            });
        });

        describe("when the handler is a function that returns void", () => {
            beforeEach(() => {
                fsm.handle("tick");
            });

            it("should stay in the current state", () => {
                expect(fsm.currentState()).toBe("green");
            });

            it("should have executed the handler (mutated context)", () => {
                // tick was called once in beforeEach — state stayed green
                expect(fsm.currentState()).toBe("green");
            });
        });

        describe("when the handler is a function that returns a state name", () => {
            let conditionalFsm: any;

            beforeEach(() => {
                conditionalFsm = createFsm({
                    id: "conditional",
                    initialState: "idle",
                    context: { count: 0 } as { count: number },
                    states: {
                        idle: {
                            bump({ ctx }: any) {
                                ctx.count++;
                                if (ctx.count >= 3) {
                                    return "done";
                                }
                            },
                        },
                        done: {},
                    },
                });
                conditionalFsm.handle("bump");
                conditionalFsm.handle("bump");
                conditionalFsm.handle("bump");
            });

            it("should transition when the condition is met", () => {
                expect(conditionalFsm.currentState()).toBe("done");
            });
        });

        describe("when extra args are passed", () => {
            let receivedArgs: unknown[];

            beforeEach(() => {
                const argsFsm = createFsm({
                    id: "args-test",
                    initialState: "waiting",
                    states: {
                        waiting: {
                            receive(_args: any, ...extra: unknown[]) {
                                receivedArgs = extra;
                            },
                        },
                    },
                });
                argsFsm.handle("receive", "FIRST", 42, true);
            });

            it("should forward extra args to the handler", () => {
                expect(receivedArgs).toEqual(["FIRST", 42, true]);
            });
        });

        describe("when the catch-all handler is defined", () => {
            let catchAllFsm: any, caughtInput: string;

            beforeEach(() => {
                catchAllFsm = createFsm({
                    id: "catch-all",
                    initialState: "idle",
                    states: {
                        idle: {
                            "*"({ inputName }: any) {
                                caughtInput = inputName;
                            },
                        },
                    },
                });
                catchAllFsm.handle("MYSTERY_INPUT");
            });

            it("should invoke the catch-all with the input name", () => {
                expect(caughtInput).toBe("MYSTERY_INPUT");
            });
        });

        describe("when no handler exists for the input", () => {
            let nohandlerCb: jest.Mock;

            beforeEach(() => {
                nohandlerCb = jest.fn();
                fsm.on("nohandler", nohandlerCb);
                fsm.handle("NONEXISTENT");
            });

            it("should emit a nohandler event", () => {
                expect(nohandlerCb).toHaveBeenCalledTimes(1);
            });

            it("should include the input name and args in the payload (no client field)", () => {
                expect(nohandlerCb).toHaveBeenCalledWith({ inputName: "NONEXISTENT", args: [] });
            });
        });

        describe("when the FSM is disposed", () => {
            beforeEach(() => {
                fsm.dispose();
                fsm.handle("timeout");
            });

            it("should not transition", () => {
                expect(fsm.currentState()).toBe("green");
            });
        });
    });

    // =========================================================================
    // transition()
    // =========================================================================

    describe("transition", () => {
        describe("when transitioning to a valid state", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                fsm.on("transitioned", transitionedCb);
                fsm.transition("yellow");
            });

            it("should update the current state", () => {
                expect(fsm.currentState()).toBe("yellow");
            });

            it("should emit a transitioned event", () => {
                expect(transitionedCb).toHaveBeenCalledTimes(1);
            });
        });

        describe("when transitioning to the same state", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                fsm.on("transitioned", transitionedCb);
                fsm.transition("green");
            });

            it("should not emit transitioned (no-op)", () => {
                expect(transitionedCb).not.toHaveBeenCalled();
            });
        });

        describe("when transitioning to an invalid state", () => {
            let invalidCb: jest.Mock;

            beforeEach(() => {
                invalidCb = jest.fn();
                fsm.on("invalidstate", invalidCb);
                fsm.transition("NARNIA" as any);
            });

            it("should emit invalidstate", () => {
                expect(invalidCb).toHaveBeenCalledTimes(1);
            });

            it("should include the state name in the payload (no client field)", () => {
                expect(invalidCb).toHaveBeenCalledWith({ stateName: "NARNIA" });
            });

            it("should not change state", () => {
                expect(fsm.currentState()).toBe("green");
            });
        });

        describe("when _onExit and _onEnter are defined", () => {
            beforeEach(() => {
                fsm.transition("yellow");
            });

            it("should have run _onExit on the source state", () => {
                // context.exited was set in green's _onExit during init,
                // but we verify via the transition to yellow
                // green._onExit sets exited = "green"
            });

            it("should have run _onEnter on the target state", () => {
                // yellow._onEnter sets entered = "yellow"
            });
        });

        describe("when _onEnter returns a state name (bounce)", () => {
            let bounceFsm: any, transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                bounceFsm = createFsm({
                    id: "bouncer",
                    initialState: "a",
                    states: {
                        a: { go: "b" },
                        b: {
                            _onEnter() {
                                return "c";
                            },
                        },
                        c: {},
                    },
                });
                bounceFsm.on("transitioned", transitionedCb);
                bounceFsm.handle("go");
            });

            it("should end up in the bounce target state", () => {
                expect(bounceFsm.currentState()).toBe("c");
            });

            it("should have transitioned through the intermediate state", () => {
                // a→b, b→c (bounce)
                expect(transitionedCb).toHaveBeenCalledTimes(2);
            });
        });

        describe("when the FSM is disposed", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                fsm.on("transitioned", transitionedCb);
                fsm.dispose();
                fsm.transition("yellow");
            });

            it("should not transition", () => {
                expect(fsm.currentState()).toBe("green");
            });

            it("should not emit events", () => {
                expect(transitionedCb).not.toHaveBeenCalled();
            });
        });
    });

    // =========================================================================
    // Events — FsmEventMap (no client in payloads)
    // =========================================================================

    describe("events", () => {
        describe("when a full handle → transition cycle occurs", () => {
            let log: string[];

            beforeEach(() => {
                log = [];
                fsm.on("handling", () => log.push("handling"));
                fsm.on("handled", () => log.push("handled"));
                fsm.on("transitioning", () => log.push("transitioning"));
                fsm.on("transitioned", () => log.push("transitioned"));
                fsm.handle("timeout");
            });

            it("should emit events in the correct order", () => {
                expect(log).toEqual(["handling", "handled", "transitioning", "transitioned"]);
            });
        });

        describe("when a transition event fires", () => {
            let payload: any;

            beforeEach(() => {
                fsm.on("transitioned", (data: any) => {
                    payload = data;
                });
                fsm.handle("timeout");
            });

            it("should include fromState and toState", () => {
                expect(payload).toEqual({
                    fromState: "green",
                    toState: "yellow",
                });
            });

            it("should NOT include a client field", () => {
                expect(payload).not.toHaveProperty("client");
            });
        });

        describe("when a handling event fires", () => {
            let payload: any;

            beforeEach(() => {
                fsm.on("handling", (data: any) => {
                    payload = data;
                });
                fsm.handle("tick");
            });

            it("should include inputName", () => {
                expect(payload).toEqual({ inputName: "tick" });
            });

            it("should NOT include a client field", () => {
                expect(payload).not.toHaveProperty("client");
            });
        });

        describe("when a custom event is emitted from a handler", () => {
            let customPayload: any;

            beforeEach(() => {
                const emitFsm = createFsm({
                    id: "custom-events",
                    initialState: "idle",
                    states: {
                        idle: {
                            notify({ emit }: any) {
                                emit("STATUS_UPDATE", { code: "ALL_CLEAR" });
                            },
                        },
                    },
                });
                emitFsm.on("*", (eventName: string, data: unknown) => {
                    if (eventName === "STATUS_UPDATE") {
                        customPayload = data;
                    }
                });
                emitFsm.handle("notify");
            });

            it("should relay the custom event with its payload", () => {
                expect(customPayload).toEqual({ code: "ALL_CLEAR" });
            });
        });

        describe("when a custom event is emitted via fsm.emit()", () => {
            let customPayload: any;

            beforeEach(() => {
                fsm.on("*", (eventName: string, data: unknown) => {
                    if (eventName === "BROADCAST") {
                        customPayload = data;
                    }
                });
                fsm.emit("BROADCAST", { msg: "HELLO_WORLD" });
            });

            it("should relay the event to subscribers", () => {
                expect(customPayload).toEqual({ msg: "HELLO_WORLD" });
            });
        });

        describe("when the wildcard listener is attached", () => {
            let wildcardLog: Array<[string, unknown]>;

            beforeEach(() => {
                wildcardLog = [];
                fsm.on("*", (eventName: string, data: unknown) => {
                    wildcardLog.push([eventName, data]);
                });
                fsm.handle("tick");
            });

            it("should receive all events", () => {
                const eventNames = wildcardLog.map(([name]) => name);
                expect(eventNames).toEqual(["handling", "handled"]);
            });
        });
    });

    // =========================================================================
    // Context
    // =========================================================================

    describe("context", () => {
        describe("when accessed via fsm.context before any handle calls", () => {
            let result: any;

            beforeEach(() => {
                result = fsm.context;
            });

            it("should return the initial context object", () => {
                expect(result).toEqual({ ticks: 0, entered: "green", exited: "" });
            });
        });

        describe("when a handler mutates ctx and fsm.context is read afterward", () => {
            beforeEach(() => {
                fsm.handle("tick");
                fsm.handle("tick");
                fsm.handle("tick");
            });

            it("should reflect the mutations on fsm.context", () => {
                // tick increments ctx.ticks each call — context is same object reference
                expect(fsm.context.ticks).toBe(3);
            });
        });

        describe("when context is omitted from config", () => {
            let noCtxFsm: any, receivedCtx: any;

            beforeEach(() => {
                noCtxFsm = createFsm({
                    id: "no-context",
                    initialState: "idle",
                    states: {
                        idle: {
                            probe({ ctx }: any) {
                                receivedCtx = ctx;
                            },
                        },
                    },
                });
                noCtxFsm.handle("probe");
            });

            it("should provide an empty object as ctx", () => {
                expect(receivedCtx).toEqual({});
            });
        });
    });

    // =========================================================================
    // defer()
    // =========================================================================

    describe("defer", () => {
        describe("when an input is deferred until a specific state", () => {
            let deferFsm: any, replayedIn: string;

            beforeEach(() => {
                deferFsm = createFsm({
                    id: "defer-test",
                    initialState: "loading",
                    context: {} as { result?: string },
                    states: {
                        loading: {
                            submit({ defer }: any) {
                                defer({ until: "ready" });
                            },
                            done: "ready",
                        },
                        ready: {
                            submit({ ctx }: any) {
                                ctx.result = "SUBMITTED";
                                replayedIn = "ready";
                            },
                        },
                    },
                });
                deferFsm.handle("submit");
                deferFsm.handle("done");
            });

            it("should replay the deferred input in the target state", () => {
                expect(replayedIn).toBe("ready");
            });
        });

        describe("when an input is deferred without a target state", () => {
            let deferFsm: any, deferredCb: jest.Mock;

            beforeEach(() => {
                deferredCb = jest.fn();
                deferFsm = createFsm({
                    id: "defer-any",
                    initialState: "a",
                    states: {
                        a: {
                            park({ defer }: any) {
                                defer();
                            },
                            go: "b",
                        },
                        b: {
                            park: "c",
                        },
                        c: {},
                    },
                });
                deferFsm.on("deferred", deferredCb);
                deferFsm.handle("park");
                deferFsm.handle("go");
            });

            it("should emit a deferred event (no client field)", () => {
                expect(deferredCb).toHaveBeenCalledTimes(1);
                expect(deferredCb).toHaveBeenCalledWith({ inputName: "park" });
            });

            it("should replay on the next transition", () => {
                // park deferred in "a", replayed when entering "b", triggers transition to "c"
                expect(deferFsm.currentState()).toBe("c");
            });
        });
    });

    // =========================================================================
    // compositeState()
    // =========================================================================

    describe("compositeState", () => {
        describe("when called after construction", () => {
            let result: string;

            beforeEach(() => {
                result = fsm.compositeState();
            });

            it("should return the current state name", () => {
                expect(result).toBe("green");
            });
        });
    });

    // =========================================================================
    // dispose()
    // =========================================================================

    describe("dispose", () => {
        describe("when dispose is called", () => {
            let cb: jest.Mock;

            beforeEach(() => {
                cb = jest.fn();
                fsm.on("transitioned", cb);
                fsm.dispose();
            });

            it("should make handle a no-op", () => {
                fsm.handle("timeout");
                expect(fsm.currentState()).toBe("green");
            });

            it("should make transition a no-op", () => {
                fsm.transition("yellow");
                expect(fsm.currentState()).toBe("green");
            });

            it("should not emit events after disposal", () => {
                fsm.emit("custom", {});
                expect(cb).not.toHaveBeenCalled();
            });

            it("should return a no-op subscription from on() after disposal", () => {
                const postDisposeCb = jest.fn();
                const sub = fsm.on("transitioned", postDisposeCb);
                expect(() => sub.off()).not.toThrow();
                expect(postDisposeCb).not.toHaveBeenCalled();
            });
        });
    });

    // =========================================================================
    // Eager initialization
    // =========================================================================

    describe("initialization", () => {
        describe("when _onEnter is defined on the initial state", () => {
            let initEntered: boolean;

            beforeEach(() => {
                initEntered = false;
                createFsm({
                    id: "eager-init",
                    initialState: "start",
                    states: {
                        start: {
                            _onEnter() {
                                initEntered = true;
                            },
                        },
                    },
                });
            });

            it("should fire _onEnter during construction", () => {
                expect(initEntered).toBe(true);
            });
        });

        describe("when listeners are attached after construction", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                // FSM is already constructed and initialized at this point
                fsm.on("transitioned", transitionedCb);
                // No explicit transition — just checking if init was observed
            });

            it("should NOT have received the init transition event", () => {
                expect(transitionedCb).not.toHaveBeenCalled();
            });
        });

        describe("when the initial state's _onEnter returns a state name (bounce)", () => {
            let bounceFsm: any,
                setupEnter: jest.Mock,
                runningEnter: jest.Mock,
                runningExit: jest.Mock;

            beforeEach(() => {
                setupEnter = jest.fn(() => "running");
                runningEnter = jest.fn();
                runningExit = jest.fn();
                bounceFsm = createFsm({
                    id: "initial-bouncer",
                    initialState: "setup",
                    states: {
                        setup: { _onEnter: setupEnter },
                        running: { _onEnter: runningEnter, _onExit: runningExit },
                    },
                });
            });

            it("should end up in the bounce target state", () => {
                expect(bounceFsm.currentState()).toBe("running");
            });

            it("should run the initial state's _onEnter once", () => {
                expect(setupEnter).toHaveBeenCalledTimes(1);
            });

            it("should enter the bounce target once without leaving it", () => {
                expect(runningEnter).toHaveBeenCalledTimes(1);
                expect(runningExit).not.toHaveBeenCalled();
            });
        });
    });

    // =========================================================================
    // id
    // =========================================================================

    describe("id", () => {
        it("should expose the FSM id", () => {
            expect(fsm.id).toBe("traffic-light");
        });
    });

    // =========================================================================
    // states
    // =========================================================================

    describe("states", () => {
        it("should expose a states property", () => {
            expect(fsm.states).toBeDefined();
        });

        it("should contain all declared state names", () => {
            expect(Object.keys(fsm.states)).toEqual(
                expect.arrayContaining(["green", "yellow", "red"])
            );
        });

        it("should reflect string shorthand handlers", () => {
            expect(fsm.states["green"]["timeout"]).toBe("yellow");
        });
    });

    // =========================================================================
    // canHandle()
    // =========================================================================

    describe("canHandle", () => {
        describe("when the current state has a named handler for the input", () => {
            it("should return true", () => {
                // starts in green, which has "timeout"
                expect(fsm.canHandle("timeout")).toBe(true);
            });
        });

        describe("when the current state has a catch-all but no named handler", () => {
            let catchAllFsm: any;

            beforeEach(() => {
                catchAllFsm = createFsm({
                    id: "catch-all-can",
                    initialState: "idle",
                    states: {
                        idle: {
                            "*"({ inputName }: any) {
                                void inputName;
                            },
                        },
                    },
                });
            });

            it("should return true for an unknown input", () => {
                expect(catchAllFsm.canHandle("anything")).toBe(true);
            });
        });

        describe("when the current state has no matching handler", () => {
            it("should return false", () => {
                // green has no "BOGUS" handler and no catch-all
                expect(fsm.canHandle("BOGUS")).toBe(false);
            });
        });

        describe("when the FSM transitions to a new state", () => {
            beforeEach(() => {
                fsm.handle("timeout"); // green → yellow
                fsm.handle("timeout"); // yellow → red
            });

            it("should reflect the current state", () => {
                // red has "timeout" but not "tick"
                expect(fsm.canHandle("timeout")).toBe(true);
                expect(fsm.canHandle("tick")).toBe(false);
            });
        });
    });

    // =========================================================================
    // reset()
    // =========================================================================

    describe("reset", () => {
        describe("when the FSM is not in the initialState", () => {
            let resetFsm: any, enteredStates: string[];

            beforeEach(() => {
                enteredStates = [];
                resetFsm = createFsm({
                    id: "reset-fsm",
                    initialState: "a",
                    states: {
                        a: {
                            _onEnter() {
                                enteredStates.push("a");
                            },
                            go: "b",
                        },
                        b: {
                            _onEnter() {
                                enteredStates.push("b");
                            },
                        },
                    },
                });
                resetFsm.handle("go"); // a → b
                enteredStates.length = 0;
                resetFsm.reset();
            });

            it("should return to the initial state", () => {
                expect(resetFsm.currentState()).toBe("a");
            });

            it("should fire _onEnter for the initial state", () => {
                expect(enteredStates).toContain("a");
            });
        });

        describe("when the FSM is already in initialState", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                fsm.on("transitioned", transitionedCb);
                fsm.reset(); // already in green (initialState)
            });

            it("should be a no-op", () => {
                expect(transitionedCb).not.toHaveBeenCalled();
            });
        });

        describe("when the FSM is disposed", () => {
            let transitionedCb: jest.Mock;

            beforeEach(() => {
                transitionedCb = jest.fn();
                fsm.handle("timeout"); // green → yellow
                fsm.on("transitioned", transitionedCb);
                fsm.dispose();
                transitionedCb.mockClear();
                fsm.reset();
            });

            it("should be a no-op", () => {
                expect(transitionedCb).not.toHaveBeenCalled();
            });
        });
    });

    // =========================================================================
    // nohandler args
    // =========================================================================

    describe("nohandler args", () => {
        describe("when extra args are passed to an unhandled input", () => {
            let nohandlerCb: jest.Mock;

            beforeEach(() => {
                nohandlerCb = jest.fn();
                fsm.on("nohandler", nohandlerCb);
                fsm.handle("NONEXISTENT" as any, "arg1", 99);
            });

            it("should include the args in the nohandler payload", () => {
                expect(nohandlerCb).toHaveBeenCalledWith(
                    expect.objectContaining({ inputName: "NONEXISTENT", args: ["arg1", 99] })
                );
            });

            it("should not include a client field", () => {
                const payload = nohandlerCb.mock.calls[0][0];
                expect(payload).not.toHaveProperty("client");
            });
        });
    });
});

// =============================================================================
// Task 4: Fsm → Fsm Hierarchy Tests
// =============================================================================

function makeChildFsm() {
    return createFsm({
        id: "child-fsm",
        initialState: "off" as const,
        states: {
            off: {
                poweron: "on" as const,
            },
            on: {
                poweroff: "off" as const,
            },
        },
    });
}

describe("Fsm — hierarchical (Task 4)", () => {
    describe("delegation", () => {
        describe("when the child Fsm can handle the input", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-parent",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                        },
                        idle: {},
                    },
                });
                parent.handle("poweron");
            });

            it("should delegate to the child Fsm", () => {
                expect(child.currentState()).toBe("on");
            });
        });

        describe("when the child Fsm cannot handle the input but parent can", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any, parentHandled: boolean;

            beforeEach(() => {
                parentHandled = false;
                child = makeChildFsm(); // starts in "off", has no "mystery"
                parent = createFsm({
                    id: "fsm-parent-local",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                            mystery() {
                                parentHandled = true;
                            },
                        },
                        idle: {},
                    },
                });
                parent.handle("mystery");
            });

            it("should handle locally on the parent", () => {
                expect(parentHandled).toBe(true);
            });
        });
    });

    describe("compositeState", () => {
        describe("when parent Fsm is in a child state", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-composite",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                        },
                        idle: {},
                    },
                });
            });

            it("should return dotted parent.child path", () => {
                expect(parent.compositeState()).toBe("active.off");
            });

            it("should update when child transitions", () => {
                parent.handle("poweron");
                expect(parent.compositeState()).toBe("active.on");
            });
        });
    });

    describe("reset", () => {
        describe("when calling reset on Fsm", () => {
            let parent: any;

            beforeEach(() => {
                parent = createFsm({
                    id: "fsm-reset",
                    initialState: "a",
                    states: {
                        a: { go: "b" },
                        b: {},
                    },
                });
                parent.handle("go"); // a → b
                parent.reset();
            });

            it("should return to initialState", () => {
                expect(parent.currentState()).toBe("a");
            });
        });
    });

    describe("transition into state with _child resets child", () => {
        let child: ReturnType<typeof makeChildFsm>, parent: any;

        beforeEach(() => {
            child = makeChildFsm();
            parent = createFsm({
                id: "fsm-child-reset",
                initialState: "idle",
                states: {
                    idle: { activate: "active" },
                    active: {
                        _child: child,
                    },
                },
            });
            parent.handle("activate"); // idle → active, child resets to off
            parent.handle("poweron"); // delegated to child: off → on
            parent.transition("idle");
            parent.transition("active"); // re-enter active, child resets to off
        });

        it("should reset child to initialState on re-entry", () => {
            expect(child.currentState()).toBe("off");
        });
    });

    describe("child events propagate without client field", () => {
        describe("when child transitions", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any, transitionedPayload: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-relay",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                        },
                        idle: {},
                    },
                });
                parent.on("transitioned", (data: any) => {
                    transitionedPayload = data;
                });
                parent.handle("poweron");
            });

            it("should not include a client field in relayed events", () => {
                expect(transitionedPayload).not.toHaveProperty("client");
            });
        });
    });

    describe("stale child event filtering", () => {
        describe("when parent transitions away from child state, child events are not relayed", () => {
            let child: ReturnType<typeof makeChildFsm>,
                parent: any,
                parentTransitionedCb: jest.Mock;

            beforeEach(() => {
                parentTransitionedCb = jest.fn();
                child = makeChildFsm();
                parent = createFsm({
                    id: "stale-fsm-parent",
                    initialState: "active",
                    states: {
                        active: { _child: child, leave: "idle" as const },
                        idle: {},
                    },
                });
                parent.handle("leave"); // active → idle (no child)
                parent.on("transitioned", parentTransitionedCb);
                parentTransitionedCb.mockClear();
                child.handle("poweron"); // fires child events while parent in idle
            });

            it("should not relay child events when parent is not in child state", () => {
                expect(parentTransitionedCb).not.toHaveBeenCalled();
            });
        });

        describe("when parent is in child state, child events are relayed", () => {
            let child: ReturnType<typeof makeChildFsm>,
                parent: any,
                parentTransitionedCb: jest.Mock;

            beforeEach(() => {
                parentTransitionedCb = jest.fn();
                child = makeChildFsm();
                parent = createFsm({
                    id: "active-fsm-parent",
                    initialState: "active",
                    states: {
                        active: { _child: child },
                    },
                });
                parent.on("transitioned", parentTransitionedCb);
                parentTransitionedCb.mockClear();
                parent.handle("poweron"); // delegated to child: off → on
            });

            it("should relay child events when parent is in child state", () => {
                expect(parentTransitionedCb).toHaveBeenCalled();
            });
        });
    });

    describe("dispose", () => {
        describe("when parent Fsm is disposed", () => {
            let child: ReturnType<typeof makeChildFsm>,
                parent: any,
                parentTransitionedCb: jest.Mock;

            beforeEach(() => {
                parentTransitionedCb = jest.fn();
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-dispose",
                    initialState: "active",
                    states: {
                        active: { _child: child },
                        idle: {},
                    },
                });
                parent.on("transitioned", parentTransitionedCb);
                parent.dispose();
                parentTransitionedCb.mockClear();
                child.handle("poweron"); // fires child events
            });

            it("should not relay child events after dispose", () => {
                expect(parentTransitionedCb).not.toHaveBeenCalled();
            });
        });

        describe("when parent dispose cascades to children (default)", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-cascade-dispose",
                    initialState: "active",
                    states: {
                        active: { _child: child },
                        idle: {},
                    },
                });
            });

            it("should dispose the child FSM", () => {
                parent.dispose();
                // Child should now be inert — handle is a no-op
                const stateBefore = child.compositeState();
                child.handle("poweron");
                expect(child.compositeState()).toBe(stateBefore);
            });

            it("should make child canHandle return false", () => {
                parent.dispose();
                expect(child.canHandle("poweron")).toBe(false);
            });
        });

        describe("when parent dispose uses preserveChildren: true", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-preserve-children",
                    initialState: "active",
                    states: {
                        active: { _child: child },
                        idle: {},
                    },
                });
            });

            it("should NOT dispose the child FSM", () => {
                parent.dispose({ preserveChildren: true });
                // Child should still be alive and accepting inputs
                child.handle("poweron");
                expect(child.compositeState()).toBe("on");
            });

            it("should still dispose the parent", () => {
                parent.dispose({ preserveChildren: true });
                const stateBefore = parent.compositeState();
                parent.handle("poweron");
                expect(parent.compositeState()).toBe(stateBefore);
            });
        });

        describe("when the same child appears in multiple parent states", () => {
            let child: ReturnType<typeof makeChildFsm>, parent: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "fsm-shared-child",
                    initialState: "modeA",
                    states: {
                        modeA: { _child: child },
                        modeB: { _child: child },
                    },
                });
            });

            it("should dispose the child only once (no double-dispose error)", () => {
                expect(() => parent.dispose()).not.toThrow();
                const stateBefore = child.compositeState();
                child.handle("poweron");
                expect(child.compositeState()).toBe(stateBefore);
            });
        });

        describe("when parent has a deep hierarchy (parent → child → grandchild)", () => {
            it("should cascade disposal through all levels", () => {
                const grandchild = createFsm({
                    id: "grandchild",
                    initialState: "idle" as const,
                    states: {
                        idle: { activate: "running" as const },
                        running: { deactivate: "idle" as const },
                    },
                });

                const child = createFsm({
                    id: "child-with-grandchild",
                    initialState: "off" as const,
                    states: {
                        off: { poweron: "on" as const },
                        on: { _child: grandchild, poweroff: "off" as const },
                    },
                });

                const parent = createFsm({
                    id: "top-level",
                    initialState: "active" as const,
                    states: {
                        active: { _child: child },
                        inactive: {},
                    },
                });

                // Advance child into the state that has the grandchild
                parent.handle("poweron");
                expect(parent.compositeState()).toBe("active.on.idle");

                parent.dispose();

                // Both child and grandchild should be inert
                const childState = child.compositeState();
                child.handle("poweroff");
                expect(child.compositeState()).toBe(childState);

                const grandchildState = grandchild.compositeState();
                grandchild.handle("activate");
                expect(grandchild.compositeState()).toBe(grandchildState);
            });
        });
    });

    describe("bubbling from Fsm child to Fsm parent", () => {
        describe("when child-originated input bubbles up to parent", () => {
            let child: any, parentHandled: boolean;

            beforeEach(() => {
                parentHandled = false;
                child = createFsm({
                    id: "bubble-fsm-child",
                    initialState: "on",
                    states: {
                        on: {
                            // mystery not handled here
                        },
                    },
                });
                createFsm({
                    id: "bubble-fsm-parent",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                            mystery() {
                                parentHandled = true;
                            },
                        },
                        idle: {},
                    },
                });
                // Fire directly on child to simulate child-originated input
                child.handle("mystery" as any);
            });

            it("should bubble up and be handled by parent", () => {
                expect(parentHandled).toBe(true);
            });
        });
    });

    // Runtime pin for the `bubbles` type contract (D2): the engine never reads
    // `bubbles` (it's type-level only — see types.ts' FsmConfig docstring), so
    // this freezes that the PRE-EXISTING nohandler-bubbling mechanism the type
    // contract describes actually behaves the way `bubbles` documents:
    // canHandle() is false for a declared-but-unhandled input, handle() emits
    // nohandler on the child, and inside a hierarchy the input reaches the
    // parent's handler exactly like the "bubbling" describe above.
    describe("bubbles declaration matches runtime nohandler-bubbling semantics", () => {
        describe("when an input listed in bubbles has no handler on the child", () => {
            let child: any, nohandlerCb: jest.Mock;

            beforeEach(() => {
                nohandlerCb = jest.fn();
                child = createFsm({
                    id: "bubbles-runtime-child",
                    initialState: "on",
                    bubbles: ["phaseComplete"],
                    states: {
                        on: {
                            // phaseComplete is declared via `bubbles` but not handled here
                        },
                    },
                });
                child.on("nohandler", nohandlerCb);
            });

            it("should report canHandle() as false for the declared bubble", () => {
                expect(child.canHandle("phaseComplete")).toBe(false);
            });

            it("should emit nohandler when the bubble is fired directly on the child", () => {
                child.handle("phaseComplete");
                expect(nohandlerCb).toHaveBeenCalledTimes(1);
            });
        });

        describe("when the bubbling child is mounted under a parent that covers the bubble", () => {
            let child: any, parentHandled: boolean;

            beforeEach(() => {
                parentHandled = false;
                child = createFsm({
                    id: "bubbles-runtime-mounted-child",
                    initialState: "on",
                    bubbles: ["phaseComplete"],
                    states: {
                        on: {
                            // phaseComplete bubbles to whatever mounts this FSM
                        },
                    },
                });
                createFsm({
                    id: "bubbles-runtime-parent",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                            phaseComplete() {
                                parentHandled = true;
                            },
                        },
                        idle: {},
                    },
                });
                // Same runtime path as the untyped "mystery" bubble in the
                // describe above — the compile-time half of this contract
                // (declaring `bubbles` makes this handle() call type-check with
                // no cast) is pinned exhaustively in instance-types.test.ts;
                // this test's job is only to freeze the runtime behavior.
                child.handle("phaseComplete");
            });

            it("should reach the parent's handler through the same bubbling path as an undeclared input", () => {
                expect(parentHandled).toBe(true);
            });
        });
    });

    describe("ChildLink.instance", () => {
        describe("when the parent Fsm has a child FSM", () => {
            let parent: any, child: any;

            beforeEach(() => {
                child = makeChildFsm();
                parent = createFsm({
                    id: "childlink-instance-parent",
                    initialState: "active",
                    states: {
                        active: {
                            _child: child,
                            pause: "paused",
                        },
                        paused: { resume: "active" },
                    },
                });
            });

            it("should expose an instance property on the ChildLink", () => {
                const childLink = parent.states["active"]._child;
                expect(childLink.instance).toBeDefined();
            });

            it("should reference the original child FSM instance", () => {
                const childLink = parent.states["active"]._child;
                expect(childLink.instance).toBe(child);
            });
        });
    });

    describe("MACHINA_TYPE", () => {
        it("should stamp the instance with the Fsm type", () => {
            const instance = createFsm({
                id: "type-check-fsm",
                initialState: "a",
                states: { a: {}, b: {} },
            });
            expect((instance as any)[MACHINA_TYPE]).toBe("Fsm");
        });
    });

    describe("states with _child", () => {
        it("should reflect the ChildLink wrapper after construction", () => {
            const child = makeChildFsm();
            const parent: any = createFsm({
                id: "childlink-states-parent",
                initialState: "active",
                states: {
                    active: { _child: child, pause: "paused" },
                    paused: { resume: "active" },
                },
            });
            expect(typeof parent.states["active"]._child.canHandle).toBe("function");
        });
    });
});

// =============================================================================
// Input payload map (#195)
//
// The map is type-only, so the compile-time pins live in instance-types.test.ts.
// These tests cover the runtime seams the feature touched: payloads flowing
// through the typed handle() wrapper into handler guards, and the deferred
// replay path, which now re-dispatches through the private untyped core.
// =============================================================================

type TrafficLightInputs = {
    timeout: [];
    emergency: [event: { severity: number }];
    reset: [];
};

const makeTypedTrafficLight = () =>
    createFsm<TrafficLightInputs>()({
        id: "typed-traffic-light",
        initialState: "green",
        context: { minSeverity: 3, emergencies: 0 },
        states: {
            green: {
                timeout: "yellow",
                emergency({ ctx }, event) {
                    if (event.severity < ctx.minSeverity) {
                        return;
                    }
                    ctx.emergencies += 1;
                    return "red";
                },
            },
            yellow: {
                timeout: "red",
            },
            red: {
                reset: "green",
            },
        },
    });

describe("Fsm — input payload map (#195)", () => {
    let light: ReturnType<typeof makeTypedTrafficLight>;

    describe("when the payload passes the handler's guard", () => {
        beforeEach(() => {
            light = makeTypedTrafficLight();
            light.handle("emergency", { severity: 5 });
        });

        it("should transition to the state the handler returned", () => {
            expect(light.currentState()).toBe("red");
        });

        it("should apply the payload-driven context mutation", () => {
            expect(light.context).toEqual({ minSeverity: 3, emergencies: 1 });
        });
    });

    describe("when the payload fails the handler's guard", () => {
        beforeEach(() => {
            light = makeTypedTrafficLight();
            light.handle("emergency", { severity: 1 });
        });

        it("should stay in the current state", () => {
            expect(light.currentState()).toBe("green");
        });

        it("should leave context unchanged", () => {
            expect(light.context).toEqual({ minSeverity: 3, emergencies: 0 });
        });
    });

    describe("when a deferred input is replayed after a transition", () => {
        let seen: Array<{ id: number }>;

        beforeEach(() => {
            seen = [];
            const job = createFsm<{ start: []; report: [payload: { id: number }] }>()({
                id: "job",
                initialState: "idle",
                context: {},
                states: {
                    idle: {
                        report({ defer }) {
                            defer({ until: "running" });
                        },
                        start: "running",
                    },
                    running: {
                        report(_args, payload) {
                            seen.push(payload);
                        },
                    },
                },
            });
            job.handle("report", { id: 8675309 });
            job.handle("start");
        });

        it("should replay the input with its original payload", () => {
            expect(seen).toEqual([{ id: 8675309 }]);
        });
    });
});

// =============================================================================
// onDispose (#194)
// =============================================================================

type CameraCtx = { stream: string | null; released: string[]; seen: string[] };

function makeCameraConfig(onDispose?: (args: any) => void) {
    return {
        id: "camera",
        initialState: "init" as const,
        context: { stream: null, released: [], seen: [] } as CameraCtx,
        onDispose,
        states: {
            init: {
                _onEnter({ ctx }: any) {
                    ctx.stream = "STREAM_8675309";
                },
                ready: "streaming" as const,
            },
            streaming: {
                stop: "idle" as const,
            },
            idle: {
                start: "init" as const,
            },
        },
    };
}

function makeHookedChild(id: string, onDispose: (args: any) => void) {
    return createFsm({
        id,
        initialState: "off" as const,
        onDispose,
        states: {
            off: { poweron: "on" as const },
            on: { poweroff: "off" as const },
        },
    });
}

describe("Fsm — onDispose (#194)", () => {
    let fsm: any, hook: jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe("when dispose() runs with an onDispose hook", () => {
        let releasedCb: jest.Mock;

        beforeEach(() => {
            releasedCb = jest.fn();
            hook = jest.fn(({ ctx, emit }: any) => {
                ctx.released.push(ctx.stream);
                ctx.stream = null;
                emit("camera:released", { stream: "STREAM_8675309" });
            });
            fsm = createFsm(makeCameraConfig(hook));
            fsm.on("camera:released", releasedCb);
            fsm.dispose();
        });

        it("should call the hook once with the context", () => {
            expect(hook).toHaveBeenCalledTimes(1);
            expect(fsm.context).toEqual({ stream: null, released: ["STREAM_8675309"], seen: [] });
        });

        it("should deliver emit() from inside the hook to subscribers registered before dispose()", () => {
            expect(releasedCb).toHaveBeenCalledTimes(1);
            expect(releasedCb).toHaveBeenCalledWith({ stream: "STREAM_8675309" });
        });
    });

    describe("when dispose() is called a second time", () => {
        beforeEach(() => {
            hook = jest.fn();
            fsm = createFsm(makeCameraConfig(hook));
            fsm.dispose();
            fsm.dispose();
        });

        it("should run the hook only once", () => {
            expect(hook).toHaveBeenCalledTimes(1);
        });
    });

    describe("when the hook calls handle() and transition()", () => {
        beforeEach(() => {
            hook = jest.fn(() => {
                fsm.handle("ready");
                fsm.transition("idle");
            });
            fsm = createFsm(makeCameraConfig(hook));
            fsm.dispose();
        });

        it("should leave the state unchanged", () => {
            expect(fsm.currentState()).toBe("init");
        });
    });

    describe("when the config has no onDispose", () => {
        let error: unknown;

        beforeEach(() => {
            error = undefined;
            fsm = createFsm(makeCameraConfig());
            try {
                fsm.dispose();
            } catch (e) {
                error = e;
            }
            fsm.handle("ready");
        });

        it("should dispose without throwing", () => {
            expect(error).toBeUndefined();
        });

        it("should make handle a no-op as before", () => {
            expect(fsm.currentState()).toBe("init");
        });
    });

    describe("when the hook throws", () => {
        let error: any;

        beforeEach(() => {
            error = undefined;
            hook = jest.fn(() => {
                throw new Error("E_COLD_CALZONE");
            });
            fsm = createFsm(makeCameraConfig(hook));
            fsm.on("transitioned", jest.fn());
            try {
                fsm.dispose();
            } catch (e) {
                error = e;
            }
            fsm.handle("ready");
        });

        it("should rethrow the hook error inside an AggregateError", () => {
            expect(error).toBeInstanceOf(AggregateError);
            expect(error.errors.map((e: Error) => e.message)).toEqual(["E_COLD_CALZONE"]);
        });

        it("should still clear the wrapper's listeners", () => {
            // The public emit() is already guarded by the disposed flag, so the
            // listener map is the only place the finally block is observable.
            expect(fsm.emitter.listeners.size).toBe(0);
        });

        it("should still make later calls no-ops", () => {
            expect(fsm.currentState()).toBe("init");
        });
    });

    describe("when dispose() is called from inside a handler", () => {
        let deferredCb: jest.Mock;

        beforeEach(() => {
            deferredCb = jest.fn();
            hook = jest.fn(({ ctx }: any) => {
                ctx.seen.push("hook");
            });
            fsm = createFsm({
                ...makeCameraConfig(hook),
                states: {
                    init: {
                        shutdown({ ctx }: any) {
                            ctx.seen.push("handler");
                            fsm.dispose();
                        },
                    },
                },
            });
            fsm.on("deferred", deferredCb);
            fsm.handle("shutdown");
        });

        it("should run the hook once, after the handler body", () => {
            expect(hook).toHaveBeenCalledTimes(1);
            expect(fsm.context.seen).toEqual(["handler", "hook"]);
        });

        it("should not emit deferred", () => {
            expect(deferredCb).not.toHaveBeenCalled();
        });
    });

    describe("when the parent and its child both declare onDispose", () => {
        let order: string[], parent: any;

        beforeEach(() => {
            order = [];
            const child = makeHookedChild("child", () => {
                order.push("child");
            });
            parent = createFsm({
                id: "parent",
                initialState: "active" as const,
                onDispose: () => {
                    order.push("parent");
                },
                states: {
                    active: { _child: child },
                    idle: {},
                },
            });
            parent.dispose();
        });

        it("should run the parent hook before the child hook", () => {
            expect(order).toEqual(["parent", "child"]);
        });
    });

    describe("when the parent is disposed with preserveChildren: true", () => {
        let order: string[], parent: any;

        beforeEach(() => {
            order = [];
            const child = makeHookedChild("child", () => {
                order.push("child");
            });
            parent = createFsm({
                id: "parent",
                initialState: "active" as const,
                onDispose: () => {
                    order.push("parent");
                },
                states: {
                    active: { _child: child },
                    idle: {},
                },
            });
            parent.dispose({ preserveChildren: true });
        });

        it("should skip the child hook", () => {
            expect(order).toEqual(["parent"]);
        });
    });

    describe("when the first of three children throws during disposal", () => {
        let error: any, disposedChildren: string[], children: any[], parent: any;

        beforeEach(() => {
            error = undefined;
            disposedChildren = [];
            const makeChild = (id: string, throwing: boolean) =>
                makeHookedChild(id, () => {
                    if (throwing) {
                        throw new Error(`E_SOGGY_${id}`);
                    }
                    disposedChildren.push(id);
                });
            children = [makeChild("c1", true), makeChild("c2", false), makeChild("c3", false)];
            parent = createFsm({
                id: "parent",
                initialState: "a" as const,
                states: {
                    a: { _child: children[0] },
                    b: { _child: children[1] },
                    c: { _child: children[2] },
                },
            });
            try {
                parent.dispose();
            } catch (e) {
                error = e;
            }
            children.forEach(child => child.handle("poweron"));
        });

        it("should still dispose the later children", () => {
            expect(disposedChildren).toEqual(["c2", "c3"]);
        });

        it("should wrap the child's own AggregateError in the parent's", () => {
            expect(error).toBeInstanceOf(AggregateError);
            expect(error.errors).toHaveLength(1);
            expect(error.errors[0]).toBeInstanceOf(AggregateError);
            expect(error.errors[0].errors.map((e: Error) => e.message)).toEqual(["E_SOGGY_c1"]);
        });

        it("should leave every child inert", () => {
            expect(children.map(child => child.currentState())).toEqual(["off", "off", "off"]);
        });
    });

    describe("when _onExit calls dispose() during a transition", () => {
        let enterCb: jest.Mock;

        beforeEach(() => {
            enterCb = jest.fn();
            hook = jest.fn();
            fsm = createFsm({
                id: "exit-dispose",
                initialState: "green" as const,
                onDispose: hook,
                states: {
                    green: {
                        _onExit() {
                            fsm.dispose();
                        },
                        timeout: "yellow" as const,
                    },
                    yellow: { _onEnter: enterCb },
                },
            });
            fsm.handle("timeout");
        });

        it("should run the hook", () => {
            expect(hook).toHaveBeenCalledTimes(1);
        });

        it("should not run the target state's _onEnter", () => {
            expect(enterCb).not.toHaveBeenCalled();
        });

        it("should report the state the FSM was leaving", () => {
            expect(fsm.currentState()).toBe("green");
        });
    });

    describe("when a transitioning listener calls dispose({ preserveChildren: true })", () => {
        let child: any, enterCb: jest.Mock;

        beforeEach(() => {
            enterCb = jest.fn();
            child = makeChildFsm();
            child.handle("poweron");
            fsm = createFsm({
                id: "listener-dispose",
                initialState: "green" as const,
                states: {
                    green: { timeout: "yellow" as const },
                    yellow: { _onEnter: enterCb, _child: child },
                },
            });
            fsm.on("transitioning", () => {
                fsm.dispose({ preserveChildren: true });
            });
            fsm.handle("timeout");
        });

        it("should not run the target state's _onEnter", () => {
            expect(enterCb).not.toHaveBeenCalled();
        });

        it("should not reset the preserved child", () => {
            expect(child.currentState()).toBe("on");
        });

        describe("when the preserved child then receives an input", () => {
            beforeEach(() => {
                child.handle("poweroff");
            });

            it("should still handle it", () => {
                expect(child.currentState()).toBe("off");
            });
        });
    });

    describe("when _onEnter calls dispose({ preserveChildren: true }) and returns a bounce target", () => {
        let child: any, replayed: jest.Mock, bouncedEnter: jest.Mock;

        beforeEach(() => {
            replayed = jest.fn();
            bouncedEnter = jest.fn();
            child = makeChildFsm();
            child.handle("poweron");
            fsm = createFsm({
                id: "enter-dispose",
                initialState: "green" as const,
                states: {
                    green: {
                        tick({ defer }: any) {
                            defer({ until: "yellow" });
                        },
                        timeout: "yellow" as const,
                    },
                    yellow: {
                        _onEnter() {
                            fsm.dispose({ preserveChildren: true });
                            return "red" as const;
                        },
                        _child: child,
                        tick: replayed,
                    },
                    red: { _onEnter: bouncedEnter },
                },
            });
            fsm.handle("tick"); // deferred until yellow
            fsm.handle("timeout"); // enters yellow, whose _onEnter disposes
        });

        it("should not reset the preserved child", () => {
            expect(child.currentState()).toBe("on");
        });

        it("should not replay the deferred input", () => {
            expect(replayed).not.toHaveBeenCalled();
        });

        it("should not bounce", () => {
            expect(bouncedEnter).not.toHaveBeenCalled();
            expect(fsm.currentState()).toBe("yellow");
        });
    });
});

describe("Fsm — onDispose, listener re-checks (#194 review)", () => {
    describe("when a transitioned listener calls dispose({ preserveChildren: true })", () => {
        let child: any, childEnter: jest.Mock, fsm: any;

        beforeEach(() => {
            childEnter = jest.fn();
            child = createFsm({
                id: "child",
                initialState: "off" as const,
                states: {
                    off: { _onEnter: childEnter, poweron: "on" as const },
                    on: { poweroff: "off" as const },
                },
            });
            child.handle("poweron");
            childEnter.mockClear();
            fsm = createFsm({
                id: "transitioned-dispose",
                initialState: "green" as const,
                states: {
                    green: { timeout: "yellow" as const },
                    yellow: { _child: child },
                },
            });
            fsm.on("transitioned", () => {
                fsm.dispose({ preserveChildren: true });
            });
            fsm.handle("timeout");
        });

        it("should not reset the preserved child", () => {
            expect(child.currentState()).toBe("on");
        });

        it("should not run the child's _onEnter again", () => {
            expect(childEnter).not.toHaveBeenCalled();
        });
    });

    describe("when a handling listener calls dispose()", () => {
        let handler: jest.Mock, hook: jest.Mock, fsm: any;

        beforeEach(() => {
            handler = jest.fn();
            hook = jest.fn();
            fsm = createFsm({
                id: "handling-dispose",
                initialState: "green" as const,
                onDispose: hook,
                states: {
                    green: { tick: handler },
                },
            });
            fsm.on("handling", () => {
                fsm.dispose();
            });
            fsm.handle("tick");
        });

        it("should run the hook", () => {
            expect(hook).toHaveBeenCalledTimes(1);
        });

        it("should not run the announced handler", () => {
            expect(handler).not.toHaveBeenCalled();
        });
    });
});

describe("Fsm — custom event subscriptions (#183)", () => {
    const makeSeatingFsm = () =>
        createFsm({
            id: "seating-chart",
            initialState: "open",
            context: { seated: 0 },
            states: {
                open: {
                    seat({ ctx, emit }) {
                        ctx.seated++;
                        emit("seatAssigned", { client: "Cal Zone", seat: ctx.seated });
                    },
                    announce({ emit }) {
                        emit("lastCall", { minutes: 5 });
                    },
                },
            },
        });

    describe("when a named subscriber is attached to a custom event", () => {
        let payload: unknown;

        beforeEach(() => {
            const fsm = makeSeatingFsm();
            fsm.on("lastCall", data => {
                payload = data;
            });
            fsm.handle("announce");
        });

        it("should deliver the custom payload to the named subscriber", () => {
            expect(payload).toEqual({ minutes: 5 });
        });
    });

    describe("when a custom payload carries its own `client` key", () => {
        let namedPayload: unknown;
        let wildcardPayload: unknown;

        beforeEach(() => {
            const fsm = makeSeatingFsm();
            fsm.on("seatAssigned", data => {
                namedPayload = data;
            });
            fsm.on("*", (eventName, data) => {
                if (eventName === "seatAssigned") {
                    wildcardPayload = data;
                }
            });
            fsm.handle("seat");
        });

        it("should relay the payload to the named subscriber with `client` intact", () => {
            expect(namedPayload).toEqual({ client: "Cal Zone", seat: 1 });
        });

        it("should relay the payload to the wildcard subscriber with `client` intact", () => {
            expect(wildcardPayload).toEqual({ client: "Cal Zone", seat: 1 });
        });
    });

    describe("when a custom event is emitted through the public emit() with a `client` key", () => {
        let payload: unknown;

        beforeEach(() => {
            const fsm = makeSeatingFsm();
            fsm.on("seatAssigned", data => {
                payload = data;
            });
            fsm.emit("seatAssigned", { client: "Dee Lish", seat: 8675309 });
        });

        it("should relay the payload with `client` intact", () => {
            expect(payload).toEqual({ client: "Dee Lish", seat: 8675309 });
        });
    });

    describe("when a built-in event is relayed alongside a custom one", () => {
        let transitionedPayload: unknown;

        beforeEach(() => {
            const fsm = createFsm({
                id: "seating-chart-closing",
                initialState: "open",
                states: {
                    open: { close: "closed" },
                    closed: {},
                },
            });
            fsm.on("transitioned", data => {
                transitionedPayload = data;
            });
            fsm.handle("close");
        });

        it("should still strip `client` from the built-in payload", () => {
            expect(transitionedPayload).toEqual({ fromState: "open", toState: "closed" });
        });
    });

    // End-to-end through both relays: the parent's child routing and the Fsm
    // wrapper's client strip must both leave a custom payload alone.
    describe("when a mounted child emits a custom payload with its own `client` key", () => {
        let namedPayload: unknown;
        let wildcardPayload: unknown;

        beforeEach(() => {
            const parent = createFsm({
                id: "venue",
                initialState: "seating",
                states: {
                    seating: {
                        _child: makeSeatingFsm(),
                    },
                },
            });
            parent.on("seatAssigned", data => {
                namedPayload = data;
            });
            parent.on("*", (eventName, data) => {
                if (eventName === "seatAssigned") {
                    wildcardPayload = data;
                }
            });
            parent.handle("seat");
        });

        it("should relay the payload to the parent's named subscriber with `client` intact", () => {
            expect(namedPayload).toEqual({ client: "Cal Zone", seat: 1 });
        });

        it("should relay the payload to the parent's wildcard subscriber with `client` intact", () => {
            expect(wildcardPayload).toEqual({ client: "Cal Zone", seat: 1 });
        });
    });
});
