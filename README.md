# opspicy

**Specifies the operations of a system by their clauses, and runs them.**

A system does things when it is asked to: it takes an expense back, invites a member, sends a reply. Each is an *operation*, and opspicy specifies one per file, in the terms of [KAOS](https://en.wikipedia.org/wiki/KAOS_(software_development)): the transition the operation makes (`DomPre`, `DomPost`), and the rules it must follow (`ReqPre`, `ReqPost`), as sentences. A sentence is checked when it has a formal definition, its *formaldef*: an expression in [Elo](https://elo-lang.org), true or false of what can be observed before and after one call.

```yaml
name: RemoveExpense
agent: Member
entry: DELETE /api/expenses/:id
input: ExpenseId
DomPre:
  - description: the expense is kept
    formaldef: kept(input.id)
DomPost:
  - description: the expense is kept no more
    formaldef: "!kept(input.id)"
ReqPost:
  - description: the balances still sum to zero
    formaldef: balanced
examples:
  - when: Ann takes back the groceries
    given: test/base, as ann
    input: { id: 1 }
    then: 204
counterexamples:
  - when: Bob takes back what Ann paid
    for: the requester paid it
    given: test/base, as bob
    input: { id: 1 }
    then: 403 expenses.notTheirs
```

opspicy reads a suite of such files, runs each case against a running system through its front door, and says what does not hold. It knows nothing of the system itself: the suite's [`config.ts`](doc/suite.md#the-configuration-configts) tells it where the front door is and how a Background is set. It complements [webspicy](https://github.com/enspirit/webspicy), which specifies a web service route by route and looks at the answer: opspicy specifies it operation by operation, and looks at the state.

## How a case runs

- **Given**: the Background is set (the database is put in a seed, and the caller is signed in), and the state is observed: `_.before`.
- **When**: the operation is called once, through the front door, with its input.
- **Then**: the state is observed again: `_.after`.

An *example* passes when its preconditions held before the call, its answer has the status and type said, and every postcondition holds. A *counterexample* passes when its input is of the operation's type, the precondition it is `for` does not hold, and the call is refused with the status and code said.

A *scenario* is a user journey: a chain of operations from one Background, each step checked as a case is. See [the suite reference](doc/suite.md#a-scenario-specificationscenariosnameyml).

Nothing is instrumented: a precondition is never made to hold. A case chooses its Background, and what is checked is that the preconditions are what the case says they are.

## Install and use

```sh
npm install -g @enspirit/opspicy       # Node 22.18 or later
opspicy path/to/suite                  # runs the suite
opspicy explorer path/to/suite         # writes explorer.html: the suite as one offline wiki
opspicy serve path/to/suite            # the same wiki, served on http://127.0.0.1:8080
```

There is also [a Docker image](doc/usage.md#the-image). The full command, its options and environment variables are in [`doc/usage.md`](doc/usage.md).

## A suite

A directory with a `config.ts`, and a `specification/` that says the system, by module:

```
config.ts
specification/
  system.yml  agents.yml                                         the system, and its modules, in order
  world.yml   backgrounds.yml                                    testing
  <module>/   state.yml  predicates.yml  functions.yml  conditions.yml  types.elo
    operations/<Operation>.yml                                   the specification
    observations/<Observation>.yml
  scenarios/<name>.yml                                           user journeys: chains of operations
```

[`doc/suite.md`](doc/suite.md) is the reference of these files. [`doc/explorer.md`](doc/explorer.md) is the reference of the explorer, and [`doc/derived.md`](doc/derived.md) lists the rules opspicy derives its categories by.

## Example

[`example/`](example/README.md) holds a small system, a splitter of a group's shared expenses, and the suite that specifies it. Its README shows how to run it.

## Principles

1. **Know the system it runs against.** No route, no name of a variable, no shape of an answer but what the configuration tells it.
2. **Act on the system only through its front door**, and through what the configuration gives it to set a Background.
3. **Write the database.** It is opened to read and nothing else.
4. **Make a precondition hold.** A case that does not start where it says it does is a finding, not something to arrange.
5. **Pass what it did not check.** A sentence with no formaldef is reported as told; an operation that does not say its transition, a `ReqPre` nothing violates and an operation nothing shows are reported as gaps.

## Development

Tests, type-checking and the release process are in [`doc/development.md`](doc/development.md).

## Status

Work in flight: nothing. What the notation and the runner do not do yet is listed in [`doc/status.md`](doc/status.md).

## Licence

[MIT](LICENSE). A document the explorer writes has inside it DM Sans, under the [SIL Open Font License](src/explorer/fonts/OFL.txt), and elo-form with Elo and Luxon, each MIT. The package holds the font too, with that licence beside it.
