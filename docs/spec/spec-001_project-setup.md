# Global Goal

Rewrite original Joe framework into a new version.
- no backward compatibility is expected
- original framework has been build 6 year ago and we want to rewrite it to improve many design choice
- using AI and challenging the architecture of this new version is expected to reach a state of the art in the re writte of this new library

# Source of Truth
"/Joe-Old" is the folder of the original framework
"/Joe" is the folder of the new framework version

Beside the code under "/Joe-Old"  it exists: "/Joe-Old/joe-fx/documentation" and "/Joe-Old/joe-viewmodels/documentation" that provide an extra documentation on the purpose of this framework

# Spec Definition
Define un "/Joe" directory the skeleton of new Joe framework aa set of 3 libraries:
-joe-core
-joe-library
  - it will merge joe-types and joe-model 
-joe-viewmodels
  - it will merge joe-viewmodel and joe-store-api 

I want those library to behave as angular library:
- using joe-core will required to import "@joe/core"
- using joe-library will required to import "@joe/types-library"
- using joe-viewmodels will required to import "@joe/viewmodels"

If joe-core, joe-library and joe-viewmodels required an directory hierarchy as angular:
joe
  /packages
    /core
      /src
   /library
      /src
  /viewmodels
      /src

it is fine we just need to fulfill requirement

# Spec Requirement
- The purpose of this library is to be reused in a Nx Project that will used angualar as frontend and next.js as backend
- Joe should comply to be a shared library between angular and next.js at least for 'core' and 'library' packages.
- When developping this project i want to be able to debug within joe framework 
- At present time the goal is migrate the code with deep refactoring.
- Validation will be done by unit test.

# TESTS 
what do you propose as fraemwork for unit testing knowing at the end joe will run in an angular and next.js project. 


# OUTPUT
Write an plan-001_project-setup.md  in docs/pnas directory to detail the implementation.