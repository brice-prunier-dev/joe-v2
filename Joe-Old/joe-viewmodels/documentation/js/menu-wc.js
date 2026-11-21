'use strict';

customElements.define('compodoc-menu', class extends HTMLElement {
    constructor() {
        super();
        this.isNormalMode = this.getAttribute('mode') === 'normal';
    }

    connectedCallback() {
        this.render(this.isNormalMode);
    }

    render(isNormalMode) {
        let tp = lithtml.html(`
        <nav>
            <ul class="list">
                <li class="title">
                    <a href="index.html" data-type="index-link">joe-viewmodels documentation</a>
                </li>

                <li class="divider"></li>
                ${ isNormalMode ? `<div id="book-search-input" role="search"><input type="text" placeholder="Type to search"></div>` : '' }
                <li class="chapter">
                    <a data-type="chapter-link" href="index.html"><span class="icon ion-ios-home"></span>Getting started</a>
                    <ul class="links">
                                <li class="link">
                                    <a href="overview.html" data-type="chapter-link">
                                        <span class="icon ion-ios-keypad"></span>Overview
                                    </a>
                                </li>

                            <li class="link">
                                <a href="index.html" data-type="chapter-link">
                                    <span class="icon ion-ios-paper"></span>
                                        README
                                </a>
                            </li>
                                <li class="link">
                                    <a href="properties.html" data-type="chapter-link">
                                        <span class="icon ion-ios-apps"></span>Properties
                                    </a>
                                </li>

                    </ul>
                </li>
                    <li class="chapter additional">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#additional-pages"'
                            : 'data-bs-target="#xs-additional-pages"' }>
                            <span class="icon ion-ios-book"></span>
                            <span>Additional documentation</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="additional-pages"' : 'id="xs-additional-pages"' }>
                                    <li class="chapter inner">
                                        <a data-type="chapter-link" href="additional-documentation/why-viewmodels.html" data-context-id="additional">
                                            <div class="menu-toggler linked" data-bs-toggle="collapse" ${ isNormalMode ?
                                            'data-bs-target="#additional-page-b03f27b9957cbc90bdbc1a822d551ce4c7361bce84210c8df919e3e9605c7fc4542839e3f2852b09385c28399f0b2c4368226e10e57cc16436774e53b35b4925"' : 'data-bs-target="#xs-additional-page-b03f27b9957cbc90bdbc1a822d551ce4c7361bce84210c8df919e3e9605c7fc4542839e3f2852b09385c28399f0b2c4368226e10e57cc16436774e53b35b4925"' }>
                                                <span class="link-name">Why ViewModels</span>
                                                <span class="icon ion-ios-arrow-down"></span>
                                            </div>
                                        </a>
                                        <ul class="links collapse" ${ isNormalMode ? 'id="additional-page-b03f27b9957cbc90bdbc1a822d551ce4c7361bce84210c8df919e3e9605c7fc4542839e3f2852b09385c28399f0b2c4368226e10e57cc16436774e53b35b4925"' : 'id="xs-additional-page-b03f27b9957cbc90bdbc1a822d551ce4c7361bce84210c8df919e3e9605c7fc4542839e3f2852b09385c28399f0b2c4368226e10e57cc16436774e53b35b4925"' }>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/why-viewmodels/joe-viewmodels.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">Joe ViewModels</a>
                                            </li>
                                            <li class="link for-chapter2">
                                                <a href="additional-documentation/why-viewmodels/viewmodels-typology.html" data-type="entity-link" data-context="sub-entity" data-context-id="additional">ViewModels Typology</a>
                                            </li>
                                        </ul>
                                    </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#classes-links"' :
                            'data-bs-target="#xs-classes-links"' }>
                            <span class="icon ion-ios-paper"></span>
                            <span>Classes</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="classes-links"' : 'id="xs-classes-links"' }>
                            <li class="link">
                                <a href="classes/BaseModel.html" data-type="entity-link" >BaseModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/DetailDataModel.html" data-type="entity-link" >DetailDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/DetailViewModel.html" data-type="entity-link" >DetailViewModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/ListDataModel.html" data-type="entity-link" >ListDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/ListViewModel.html" data-type="entity-link" >ListViewModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/PageResult.html" data-type="entity-link" >PageResult</a>
                            </li>
                            <li class="link">
                                <a href="classes/PagingLinks.html" data-type="entity-link" >PagingLinks</a>
                            </li>
                            <li class="link">
                                <a href="classes/SearchableLocalListDataModel.html" data-type="entity-link" >SearchableLocalListDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/SearchableRemoteListDataModel.html" data-type="entity-link" >SearchableRemoteListDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/StringListDataModel.html" data-type="entity-link" >StringListDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/StringSearchableRemoteListDataModel.html" data-type="entity-link" >StringSearchableRemoteListDataModel</a>
                            </li>
                            <li class="link">
                                <a href="classes/ViewModelManager.html" data-type="entity-link" >ViewModelManager</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#interfaces-links"' :
                            'data-bs-target="#xs-interfaces-links"' }>
                            <span class="icon ion-md-information-circle-outline"></span>
                            <span>Interfaces</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? ' id="interfaces-links"' : 'id="xs-interfaces-links"' }>
                            <li class="link">
                                <a href="interfaces/IDataContext.html" data-type="entity-link" >IDataContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/INotifier.html" data-type="entity-link" >INotifier</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/IReleasable.html" data-type="entity-link" >IReleasable</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/IRuntimeContext.html" data-type="entity-link" >IRuntimeContext</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ISearchService.html" data-type="entity-link" >ISearchService</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/IViewModel.html" data-type="entity-link" >IViewModel</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/IViewModelBehavior.html" data-type="entity-link" >IViewModelBehavior</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RuntimeEntry.html" data-type="entity-link" >RuntimeEntry</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#miscellaneous-links"'
                            : 'data-bs-target="#xs-miscellaneous-links"' }>
                            <span class="icon ion-ios-cube"></span>
                            <span>Miscellaneous</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="miscellaneous-links"' : 'id="xs-miscellaneous-links"' }>
                            <li class="link">
                                <a href="miscellaneous/enumerations.html" data-type="entity-link">Enums</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/functions.html" data-type="entity-link">Functions</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/typealiases.html" data-type="entity-link">Type aliases</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/variables.html" data-type="entity-link">Variables</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <a data-type="chapter-link" href="routes.html"><span class="icon ion-ios-git-branch"></span>Routes</a>
                        </li>
                    <li class="chapter">
                        <a data-type="chapter-link" href="coverage.html"><span class="icon ion-ios-stats"></span>Documentation coverage</a>
                    </li>
                    <li class="divider"></li>
                    <li class="copyright">
                        Documentation generated using <a href="https://compodoc.app/" target="_blank" rel="noopener noreferrer">
                            <img data-src="images/compodoc-vectorise-inverted.png" class="img-responsive" data-type="compodoc-logo">
                        </a>
                    </li>
            </ul>
        </nav>
        `);
        this.innerHTML = tp.strings;
    }
});