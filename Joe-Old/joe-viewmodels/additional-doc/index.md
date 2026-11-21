# @Why JOE ViewModel Framework

## Lexicon

> `RuntimeEntry`: Json instance that reference a `ViewModel` and publish all the properties that drives its Lifecycle .
>
> `GC`: ViewModel Garbage Collector process which principle is to release `ViewModel` references for Javascript Garbage Collector to clean them.
>
> `Query`: Json key values that defines the identity of a `ViewModel`.
>

## JOE ViewModel Pattern 

Some of you may be disapointed by `ViewModel` or `Statefull` pattern when `Redux & Immutable` seems so trendy.

**Why !**

Some time you see pattern that conceptually are interresting but on the field it doesn't help you.

`Redux & Immutable` and are one of those regarding SPA.
`Redux & Immutable` introduce a useless complexity without tacking the global picture.

My purpose is not `Redux & Immutable` bashing but on one hand those techno are just scratching the surface
of what you need when coding on SPA and the other hand in make it complex and painfull...

- How do you manage complex model (hierarchy of data having list of list) with `Redux & Immutable`:
  - how many mutation and reducer should you declare: 10,20,30...
  - how do you handle external reference...
  - From my experience a new evolution that changed the coding landscape has been the move to NoSql:
    - Your Data Model are no more `Record` but a complex element hierarchy.
- how do you handle a ChangeSet to display on UI what is inserted, modified...,
  - NB: Don't say a `diff` if you never work on complex model...
- what is the logic of your model livecycle when you have dependency...
  - Ex. A Cutomer Contract that relies on a `Base Contract Model` and override some parts.
- how do you propose an unify coding logic to handle data model (create or update) either via an UI or by code...
  - NB: I often had to implement an UI where the user upload an *.csv file to enable batch data model creation or update by code:
    - You have to display what entity are 'created' or 'updated' and for those what fields has been modifed.
    - Validation result for each entity is obviously mandatory...
  - Implementing CRUD operation via an UI or by Code should be the same...

**Why !**

Half of the features you'll need are not native to Redux & Immutable...

- Persistance Validation
- ChangeSet
- Business behaviour
- Transient property
- External reference

I don't say `Redux & Immutable` can't not work ... it exists simpler and more efficient way to manage `Domain Models` in an app.

All the critics i've read on `ViewModel` or `Statefull` pattern come from persons that don't know how to correctly implement these patterns.

- `Redux & Immutable` ask you to follow some usage to make it work why do you think it s different for `ViewModel` or `Statefull` pattern.

The difference is with `ViewModel` or `Statefull` pattern you code quite more simpler and evolutive.

JOE is not only a framework that brings technical solution to data management but it also propose an architecture to organize your code and tackle `Business Complexity` in a Single Page Application:

![flow diagram](../additional-img/joe-app-architecture.png)

- **Resolver** handle Navigation to inject the `ViewModels` required by an UI Component,
- **ViewModel** manage and publish `Domain Model` 
  - life cycle,
  - loading,
  - saving,
  - validation
  - business logic
  - External dependencies: Ex `Reference table`
  - ...
- **View Element** implement `Domain Model` editing & runtime behaviour

NB: On Angular, JOE allows UI Component to use  on `On push` Change detection to optimize rendering engine:

- A ViewModel publish an 'onStateChange' observable for UI Component to re render its DOM.

- At last a a `Business Context` can be an `hierarchy` of `View Model` as `Business Domain` can be an `hierarchy` of `View Element`.


## JOE by example

Let me discribe  real case story to illustrate JOE

_I've worked on `Gaz business` where a `Customer contract` relies on `Core Corporate Contract`, the `Customer contract` by itself was 4 levels deep hierarchy having multiple branch including a list of formula that can override parts of the `Core Corporate Contract` ones. Each formula has a list of parameters as `mollecule` unit that may required `convertion` to comply with the `Core Corporate Contract` definition... The final goal of a `Customer contract` was to valuate the deal it describes._

_On the UI the end user was editing the `Customer contract` parameters and running simulation to define the right set of formulas that matches the deal, errors should be  computed live, any action should be cancellable in any order (not just the last action...). During a simulation the end user should be able to make round trip to other contract to check other formulas without loosing its inputs..._

_When an external formula was interesting, the user could import it into its `Customer contract` ... doing so implied to create part of the contract by code._

The business was tricky but Joe implementation was clear:

- The `Customer contract` View Model had following dependencies
  - `Core Corporate Contract` View Model
  - `Currency Converter Referential` View Model
  - `Mollecule Converter Referential` View
  - `Currency Convertion Rate Timeseries`
  - `Mollecule index Timeseries` View Model

Beside the basic `View Model` behaviours, the `Customer Contract` View Model was implementing two business feature across all its dependencies:

- Publish a `Customer Contract View` that merged the `Core Corporate Contract` with the current `Customer contract` overrides.
- Valuate the `Customer Contract Deal' into different unit over different periods.

Once you've build your ViewModel hiearchy everything you'll need was in the model.
By being statefull every commponent were in sync and can share data.
A very basic OnViewDataChanged and OnStateChanged Observable was pushing refresh notification to the rendering engine.

[**Next...**](./documentation/joe-view.html)
