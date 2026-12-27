# tests/unit/support

Fixtures shared by the pure tests. No DOM, no assertions.

| File                     | What it is                                                    |
| ------------------------ | ------------------------------------------------------------- |
| `gestureHarness.ts`      | A gesture machine plus a clock you control                    |
| `gestureController.ts`   | A controller with its collaborators stubbed                   |
| `hpCheckWorld.ts`        | One character hit, undone and edited by hand, whispers kept   |
| `undoWorld.ts`           | A damage card undone in Foundry, posts to ComeOnOverUno kept  |
| `sequenceHarness.ts`     | Building and inspecting event sequences                       |
| `buildAutoApplyWorld.ts` | The Foundry behind the strike automation's ports              |
| `worldSwapTable.ts`      | A GM in a world, a fake ComeOnOverUno, a hand-fired beat      |
| `cooFoundryExport.ts`    | A character as ComeOnOverUno's "Foundry VTT" export writes it |
| `companionWorld.ts`      | A GM's world for companion sheets, every write recorded       |
| `dualClasses.ts`         | Class items shaped as PF2e's own, for the dual class port     |
| `facingWorld.ts`         | A GM's world for default token facing, hooks caught by name   |
| `levelWorld.ts`          | Actors with pending levels, every write and note in one log   |
| `relayWorld.ts`          | Players' kept PF2e Automations messages and the GM replaying  |

## Time is an argument here

`gestureHarness.ts` exists so tests can say "now 400ms have passed" instead of waiting. The gesture
machine takes time as an input and never reads a clock, which is what makes long presses, double taps
and their interactions testable in milliseconds and immune to flake.

A test that waits for a real timer is a test that will eventually fail on a loaded CI machine, and
the failure will look like a bug in the gesture rather than in the test.

`worldSwapTable.ts` does hand its beat a zero-delay timer, which is not a wait: it resolves once the
awaits already queued have run, so it does not get slower or flakier under load.

## Adoption is enforced

`npm run check:support` fails if a module here is imported by nothing, so an extracted fixture cannot
sit unused beside the hand copies it was meant to replace.
