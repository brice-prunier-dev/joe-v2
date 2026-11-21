# ViewModel Typology

## Lexicon

> `View`: instance that is either an Objview<T> or a Setview<T> or a Mapview<T>.
>
> `Data`: pure Json: .

A soon you design a `Business Model` you realize the need of a dedicated class to publish it and rule its lifecycle`:

- What is the identity of a `Model`,
- Is a `Model` loaded ?,
- How should i load a `Model`.
- When should i release a `Model`
- If a `Model` already exists how do i retrieve it...

At least those features are enougth to justify the need of `Model` manager.
As this concept already exists as `ViewModel` Joe re use this pattern.

## Is your Model is a Data or a View

A `View` is a class whose role is to be a `View of T` where `T` is `data`. 
A `View` is usefull when you need to edit `T` or to enhance `T` with business behaviour.
However if you just need to read `T` properties you don't need to go with a `View`.

On an other hand there can be 3 types of `T Model` according the root element:

- it is an object
- it is an array
- it is a Map (aka Typescript record)

Mixing these two concepts make 6 type of ViewModel 

### As diagram worth 1000 lines of text:

![flow diagram](./additional-img/joe-element.jpg)


 [__Next...__](./joe-domain-model.html)