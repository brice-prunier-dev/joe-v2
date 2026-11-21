# JOE ViewModel

 The two first use cases you face when you have to manage a `Model` are

- publishing the data
- rule its lifecycle

It means :

- Handling an identity of a `Model`:
  - Does it already exists or should you fetch it?
- Is a `Model` loaded ?,
- How a `Model` should be loaded ?.
  - How to handle `Model` dependencies...
- When a `Model` should be release ,

At least those features are enougth to justify the need of a dedicated class (cf. SOLID).

If you do remember this pattern has been existing for many years... it was called `ViewModel`.

## ViewModel Manager

Since a ViewModel is a class designed to publish a `Model` the big picture of an application is the following:


![flow diagram](../../additional-img/joe-app-architecture.png)

User navigation relies on a rooting engine:

- For a `route` one to many  `Resolver` is/are instanciated to provide one to many `ViewModel` into a Data message that is expected by a specific UI Component.
- To do so the `Resolver.s` relies on a `ViewModel Manager` singleton that rules all the active `ViewModels`.
- When the `ViewModel Manager` can't provide an exiting `ViewModels` it instanciate the one that is expected.
- Once a `Resolver` get its `ViewModels` it insure its loading status (can triger a chain of dependencies).
- When a `ViewModel` load its `Model` the process is asynchronous and relies on continuation (no async await) to allow the `Routing engine` continue.
- When a UI Component is instanciate it received via the routing framework the `ViewModel.s` it needs.
  - It just have to bind its UI on it/them.
- Each `navigation` updates the `ViewModel Manager's` state according the current.s UI Component of each `outlet.s`.
  - The `ViewModel Manager` doesn't rely on a pure `smart pointer` logic it is extended with two other principles:
    - A `ViewModel` that is editing stay active until it is commited or cancelled,
    - A `ViewModel` enforce a `Validity Date` pattern that keep it active for a certain period once unused...
  - This strategy not only optimize user's navigation but it also autorize `context switching`:
    - An user is no more stick to its `editing form`under the penalty to loose its work.
    - *Making a round trip navigation to check an info and retrieving your UI as it was is a built in feature of Joe.*

## ViewModel Overview

The primary goal of a `ViewModel is to publish a `Model`:

- **Turn a `JSON Model` statically typed  as `T` into a `Domain Model< T >`  class also typed as `T` but enabling the following features:**

- Customization:
  - a `JSON Dto` is a pure data object (aka DTO) when `Business Model` often requires specialized functions to read or write data:
    - `View Element< T >` is the place to declare these specific methods or properties.
  - You can have 3 different flavors of `View Element`:

    - Objview< T >: an object `View Element` implementing T,
    - Setview< T >: an array `View Element` of T,
    - Mapview< T >: a dictionnary `View Element` of T,

![flow diagram](../../additional-img/joe-view.png)

- `Type Element` validation
  - Validation relies on a `Type Element` definition (Cf. enhanced Json Schema ) that matches `T` Typescript interface.
  - For performance reason `Validation` can be scoped to a single property change or to the global state.

- `Element Model` serialization 
  - Dispite the fact that a any `View Element` can be enhanced with custom functions and properties,
  a `View Element` expose an $json() function that return its current state as a pure `JSON element` matching `T` interface.

- `ChangeSet` management:
  - As long a property is unchanged a `View Element` reads the value on its _source_  (`JSON element`),
  - As soon a `View Element` is editing it expose an `$editor` that publish all properties & behaviours needed by an edition.
    - Once a property is modified its new value is spare at the `View Element Editor` level.
    - On `endEdit()` or `cancelEdit()` the  `Editor` is released what free all resources used for edition 
      - NB: On `endEdit()` all the changes are apply to  the _source_  (`JSON instance)`


## Summary

The `View Architecture` has a low memory footprint because it is not `cloning` the existing `JSON Graph`, it just create a `View of T` as a `Proxy`.

- On a `View Model` only the root element is instanciated, all children `View Elements ` are instanciated upon `Graph navigation`.

 [__Next...__](./viewmodel-02-typology.html)
