# Joe-Fx

JOE stand for **J**son **O**bject **E**lement

Joe-Fx is the main module of JOE Framework that is a set of tools to manage data in a SPA.

Joe-fx propose a tool kit to define model type with a way to enforce all the rules that are nessary. 
Those model type definition can be extend into model view that enforce all the edition logic of those model on a UI inteface:

- Continous validation on edition,
- Validation state by property, element or model,
- Changeset Management (dirty, touched, etc.)
- Changeset rollback,
- Persistence process via a distribute architecture (api).

Those feature targeting simple as complex hierarchy model.

A core principle in JOE is to propose a toolkit you can badapt and customize:

- JOE is not an **all at once solution**,
- JOE provide a foundation for you to build the solution you need.
  - You can `customize` and `enhanced` every piece of the solution.  

## Developer Doc

A detail documentation of JOE-FX is available in the "Additional Documentation" [Section](additional-documentation/why-joe.html).

## Build

Run `ng build joe-fx` to build the project. The build artifacts will be stored in the `dist/` directory.

## Publishing

After building your library with `ng build joe-fx`, go to the dist folder `cd dist/joe-fx` and run `npm publish`.

## Running unit tests

Run `ng test joe-fx` to execute the unit tests via [Jest](https://jestjs.io).

