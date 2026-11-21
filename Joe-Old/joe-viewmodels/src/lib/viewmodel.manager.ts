import {
    JoeLogger,
    sameObject,
    JsonObj,
    isBlank,
    IViewElement,
    Tobject
} from 'joe-fx';

import {ViemModelConstructor, RuntimeEntry, IRuntimeContext, DEFAULT_OUTLET, NO_OUTLET} from './types';


import {nextValidityDate} from './helpers';
import { DetailViewModel } from './viewmodels';
import { queryById, queryDefault } from './queries';
import { BaseModel } from './viewmodels/base.model';

export type ViewModelManagerConfig = {
    gc_periog: number;
}
/**
 * ViewModelManager is supposed to be a singleton instance that manage the ViewModels lifecycle 
 * 
 * The core lifecycle principle for a ViewModel is on a 'validity' date that tell until when a ViewModel is valid.
 * 
 * As soon a 'validity' date become obsolete its ViewModels is turn inactive and can be release to be gabage collected.
 *  
 * The lifecycle of a ViewModel relies on an { @Link type/RuntimeEntry |RuntimeEntry } that:
 * 
 * - enforce all the data that drives the  
 * 
 */
export class ViewModelManager {
    // #endregion Properties (8)

    // #region Constructors (1)

    constructor(config?: ViewModelManagerConfig) {
        this._currents = {};
        this._vmEntries = [];
        this.doGC = true;
        if( config?.gc_periog) {
            this.GC_PERIOD = config.gc_periog;
        }
        // this.onCurrentViewModelChanged = new Subject<IRuntimeContext>();
    }
    // #region Properties (8)

    public readonly GC_PERIOD: number = 30000;
    public readonly VALIDITY_OFFSET: number = 60;

    // #endregion Constructors (1)

    // #region Public Static Methods (2)

    public static INSTANCE: ViewModelManager;
    public static NULL_INSTANCE<T extends IRuntimeContext>( vmtype: ViemModelConstructor<T> ): T {
        const key = (vmtype as any).name;
        const entry =  ViewModelManager.INSTANCE.createViewModelEntry( key, queryDefault );
        var vm = new vmtype(entry);
        (vm as unknown as BaseModel<unknown>).setRunningOp('Loading...');
        return vm as T;
    }

    // #endregion Public Methods (16)

    // #region Private Static Methods (1)


    public static runGC() {
        ViewModelManager.INSTANCE.gc();
    }

    // public readonly onCurrentViewModelChanged: Subject<IRuntimeContext>;

    private _ci: any;
    private _currents: {[name: string]: IRuntimeContext};

    private nextValidityDate(): Date {
        const newValidityDate = new Date();
        const secOffset = newValidityDate.getSeconds() + this.VALIDITY_OFFSET;
        newValidityDate.setSeconds(secOffset);
        return newValidityDate
    }

    private updateLifecycleValidity(entry: RuntimeEntry, stack: RuntimeEntry[], newDate: Date ): void {
        if (entry && !stack.includes(entry)) {
            stack.push(entry);
            entry.validity = newDate;
            if (!!entry.dependencies) {
                for (const dep of entry.dependencies) {
                    const newEntry = stack.find(
                            (e) => e.key === dep.key && sameObject(e.query, dep.query)
                        )
                    if (newEntry === undefined) {
                        this.updateLifecycleValidity( dep, stack,  newDate);
                    }
                }
                // entry.dependencies.forEach((dep) => {
                //     const newEntry = stack.find(
                //             (e) => e.key === dep.key && sameObject(e.query, dep.query)
                //         )
                //     if (newEntry === undefined) {
                //         stack.push(dep);
                //         this.updateLifecycleValidity( dep, stack,  newDate);
                //     }
                   
                //}, this);
            }
        }
    }

    private _getCurrentOutlet(context: IRuntimeContext): string {
        var entry = Object.entries(this._currents).find(e => e[1] === context);
        return entry !== undefined ? entry[0] : NO_OUTLET;
    }


    private _setCurrent(context: IRuntimeContext | undefined, outlet: string = DEFAULT_OUTLET) {
        const previousCurrent = this._currents[outlet];
        if (previousCurrent !== context) {
            if (previousCurrent !== undefined) {
                previousCurrent.entry.current = false;
            }
            if (context !== undefined) {
                this._currents[outlet] = context;
                context.entry.current = true;
                context.entry.parentContext = undefined;

            } else if (previousCurrent !== undefined) {
                delete this._currents[outlet];
            }
            // this.onCurrentViewModelChanged.next(context!);
        }

    }
    // private _deprecatedCache: IDataInfo[];
    private _vmEntries: RuntimeEntry[];

    public doGC: boolean;

    // #endregion Public Static Methods (2)

    // #region Public Methods (16)

    public clearCache() {
        const cache = this._vmEntries;
        if (cache.length > 0) {
            cache.forEach((vm) => vm.instance!.terminate());
            this.gc();
        }
    }

    public clearViewModels(key: string = '*', query?: JsonObj) {
        const vmEntry = isBlank(query)
            ? this._vmEntries.find((e) => e.key === key || key === '*')
            : this._vmEntries.find((e) => e.key === key && sameObject(e.query, query));
        if (vmEntry) {
            vmEntry.instance!.terminate();
            this.gc();
        }
    }

    public createViewModelEntry(key: string, query: JsonObj = {}): RuntimeEntry {
        return {
            key,
            query: query,
            instance: null,
            validity: nextValidityDate(),
            current: false,
            active: false,
        };
    }

    public gc() {
        const now = new Date();
        const vmEntries = this._vmEntries;
        const logger = JoeLogger;
        logger.group('GC');
        try {
            if (vmEntries && vmEntries.length) {
                logger.log('' + vmEntries.length + '# RuntimeContext to check');
                if (!JoeLogger.isProd) {
                    vmEntries.forEach((val, idx, arr) => {
                        this.traceEntry(val, now, idx);
                    }, this);
                    logger.separator();
                }
                const validEntries: RuntimeEntry[] = [];
                const validityStack: RuntimeEntry[] = [];
                const newValidity = this.nextValidityDate();
                
                for (const e of vmEntries) {
                    if(!isBlank(e) 
                        && !isBlank(e.instance) 
                        && (e.static || (e.active && e.current))) {
                            this.updateLifecycleValidity( e, validityStack,  newValidity);
                    }
                   
                }
                for (const e of vmEntries) {
                    if(!isBlank(e) 
                        && !isBlank(e.instance) 
                        && !e.static 
                        && !e.current 
                        && e.active 
                        && !validityStack.includes(e)
                        && (e.instance!.running  || e.instance!.editingS()) ) {
                            this.updateLifecycleValidity( e, validityStack,  newValidity);
                    }
                   
                }
                
                if (!JoeLogger.isProd) {
                    logger.separator();
                    vmEntries.forEach((val, idx, arr) => {
                        this.traceEntry(val, now, idx);
                    }, this);
                    logger.separator();
                }    
                vmEntries.forEach((entry, index, list) => {
                    if (isBlank(entry)) {
                        logger.header('RuntimeEntry undefined ');
                    } else if (isBlank(entry.instance)) {
                        logger.header('RuntimeEntry instance undefined ');
                    } else {
                        if (
                            entry.active &&
                            (entry.current || entry.static || now < entry.validity)
                        ) {
                            validEntries.push(entry);
                        } else {
                            logger.group('RELEASING : ' + entry.instance!.contextname);
                            JoeLogger.info('type: ' + entry.key);
                            JoeLogger.info('query: ' + JSON.stringify(entry.query));
                            try {
                                entry.instance!.release();
                            } catch (ex) {
                                logger.error(ex as Error);
                            }
                            logger.endgroup();
                        }
                    }
                });
                this._vmEntries = validEntries;


            }
        } catch (ex) {
            logger.error(ex as Error);
        }
        logger.endgroup();
    }

    /**
     * Retreive an active ViewModel from the list of active Entry
     * @param key 
     * @param query 
     * @param outlet 
     * @returns 
     */
    public getViewModel<T extends IRuntimeContext>(key: string | ViemModelConstructor<any>, query: JsonObj, outlet: string = NO_OUTLET): T | undefined {
        let vmEntry: RuntimeEntry | undefined = undefined;

        if (typeof(key) === 'string') {
            vmEntry = (outlet === NO_OUTLET)
                ? this._vmEntries.find(
                    (e) => e.key === key && sameObject(e.query, query)
                )
                : this._vmEntries.find(
                    (e) => e.outlet === outlet && e.key === key && sameObject(e.query, query)
                ) ?? this._vmEntries.find(
                    (e) => e.key === key && sameObject(e.query, query)
                );
        } else {
            vmEntry = (outlet === NO_OUTLET)
                ? this._vmEntries.find(
                    (e) => e.instance instanceof (key as any) && sameObject(e.query, query)
                )
                : this._vmEntries.find(
                    (e) => e.outlet === outlet && e.instance instanceof (key as any) && sameObject(e.query, query)
                ) ?? this._vmEntries.find(
                    (e) => e.instance instanceof (key as any) && sameObject(e.query, query)
                );
        }

        return vmEntry ? (vmEntry.instance as T) : undefined;

    }

    getCurrentViewModel(outlet: string = DEFAULT_OUTLET): IRuntimeContext {
        return this._currents[outlet]!;
    }



    getCurrentDependentViewModel<T extends IRuntimeContext>( vmtype: ViemModelConstructor<T>, query?: JsonObj, outlet: string = DEFAULT_OUTLET
    ): T {
        const currentOutletVm = this._currents[outlet]!;
        const vmKey = vmtype.name;
        const matchingDependenciesByType = currentOutletVm.entry.dependencies!.filter(e => e.key === vmKey );
        if (matchingDependenciesByType.length === 1) {
            const matchingDependencyByType = matchingDependenciesByType[0]!;
            if (query === undefined || sameObject(matchingDependencyByType.query, query)) {
                return matchingDependencyByType.instance! as T;
            }
        } else if (query) {
            const matchingDependency = matchingDependenciesByType.find(e => sameObject(e.query, query));
            if (matchingDependency) {
                return matchingDependency.instance! as T;
            }
        }
        throw new Error(`No dependenant viewmodel on ${currentOutletVm.contextname} matches ${vmKey} with query ${JSON.stringify(query)}!`);
    }

    resolveChildDataContext<T, V extends IViewElement & T>( 
        childElement:V, 
        outlet: string = DEFAULT_OUTLET,
        vmtype?: ViemModelConstructor<DetailViewModel<T, V>>,
        ...args: any[] 

    ): DetailViewModel<T, V>  {
        vmtype ??= DetailViewModel.prototype.constructor as unknown as ViemModelConstructor<DetailViewModel<T, V>>;
        const currentOutletVm = this._currents[outlet]!;
        const src = childElement.$src;
        const query =queryById(src.path );
        const key = childElement.$src.type.title;
        const entry = currentOutletVm.entry.dependencies!
            .find (e => e.key === key && sameObject(e.query, query));

        if (entry === undefined) {
            const parentContextEntry = currentOutletVm.entry;
            const parentContextEntryDependencies = parentContextEntry.dependencies ?? (parentContextEntry.dependencies = []);
            var newentry = this.createViewModelEntry(key, query);
            newentry.parentContext = parentContextEntry;
            if (!parentContextEntryDependencies.includes(newentry)) {
                parentContextEntryDependencies.push(newentry);
            }
            const otype = src.type as unknown as Tobject;
            const vm = vmtype
                ? new vmtype(newentry, ...args)
                : new DetailViewModel<T,V>(newentry, otype, ...args);

            vm.setModel(childElement);
            JoeLogger.log(
                `Resolved Dependent ViewModel: ${key} and ${JSON.stringify(query)} with new instance`
            );
            this._vmEntries.push(newentry);
            return vm;
        } else {
            const vm = entry.instance! as DetailViewModel<T, V>;
            JoeLogger.log(
                `Resolved Current ViewModel ${vm?.contextname} and ${JSON.stringify(query)} from cache`
            );
            return vm;
        }
    }


    public resolveCurrentDataContext<T extends IRuntimeContext>(
        vmtype: ViemModelConstructor<T>,
        query: JsonObj,
        outlet: string = DEFAULT_OUTLET,
        ...args: any[] 
    ): T {
        const key = (vmtype as any).name;
        let vm = this.getViewModel<T>(vmtype, query, outlet);
        if (vm !== undefined) {
            if (!(vm.entry as RuntimeEntry).active) {
                vm = undefined;
                this.gc();
            } else {
                JoeLogger.log(
                    `Resolved Current ViewModel ${vm?.contextname} and ${JSON.stringify(query)} from cache`
                );
                vm.clearError();
            }
        }
        if (vm === undefined) {
            const newentry = this.createViewModelEntry(key, query);
            vm = new vmtype(newentry, ...args);
            JoeLogger.log(
                `Resolved Current ViewModel ${vm?.contextname} and ${JSON.stringify(query)} with new instance`
            );
            const shouldStartGC = this._vmEntries.length === 0;
            this._vmEntries.push(newentry);

            if (shouldStartGC) {
                this._startGC();
            }
        }
        this._setCurrent(vm!, outlet);
        return vm!;
    }

    
    public resolveDependentDataContext<T extends IRuntimeContext>(
        vmtype: ViemModelConstructor<T>,
        query: JsonObj,
        owner: IRuntimeContext,
        ...args: any[] 
    ): T {
        const key = (vmtype as any).name;
        const parentContextEntry = owner.entry;
        const parentContextEntryDependencies = parentContextEntry.dependencies ?? (parentContextEntry.dependencies = []);
       
        let vm = this.getViewModel<T>(vmtype, query);
        if (vm !== undefined) {
            if (!(vm.entry as RuntimeEntry).active) {
                vm = undefined;
                this.gc();
            } else {
                JoeLogger.log(
                    `Resolved Dependent ViewModel: ${key} and ${JSON.stringify(query)} from cache`
                );
                vm.clearError();
                
                vm.entry.parentContext = parentContextEntry;
                if (!parentContextEntryDependencies.includes(vm.entry)) {
                    parentContextEntryDependencies.push(vm.entry);
                }
            
            }
        }
        if (vm === undefined) {
            const newentry = this.createViewModelEntry(key, query); 
                
            newentry.parentContext = parentContextEntry;
            if (!parentContextEntryDependencies.includes(newentry)) {
                parentContextEntryDependencies.push(newentry);
            }
            
            vm = new vmtype(newentry, ...args);
            
            JoeLogger.log(
                `Resolved Dependent ViewModel: ${key} and ${JSON.stringify(query)} with new instance`
            );

            this._vmEntries.push(newentry);

        }

        return vm!;
    }

    public resolveStaticDataContext<T extends IRuntimeContext>(
        vmtype: ViemModelConstructor<T>,
        query: JsonObj,
        ...args: any[] 
    ): T {
        const key = (vmtype as any).name;
        let vm = this.getViewModel<T>(vmtype, query);
        if (vm !== undefined) {
            JoeLogger.log(
                `Resolved Static ViewModel: ${key} and ${JSON.stringify(query)} from cache`
            );
            vm!.clearError();
        }
        if (vm === undefined) {
            const newentry = this.createViewModelEntry(key, query);
            vm = new vmtype(newentry, ...args);
            JoeLogger.log(
                `Resolved Static ViewModel: ${key} and ${JSON.stringify(query)} with new instance`
            );
            const shouldStartGC = this._vmEntries.length === 0;
            this._vmEntries.push(newentry, ...args);

            if (shouldStartGC) {
                this._startGC();
            }
        }
        const entry = vm!.entry as RuntimeEntry;
        if (!entry.static) {
            entry.static = true;
        }

        return vm!;
    }

    
    
    public traceEntry(entry: RuntimeEntry, now: Date, idx: number): void {
        if (entry.instance) {
            JoeLogger.group(`${entry.instance.contextname}: ${JSON.stringify(entry.query)})`);
        } else {
            JoeLogger.group(`Released entry: ${entry.key} - ${JSON.stringify(entry.query)}`);
        }

        if (entry.static) {
            JoeLogger.info('static');
        } else if (entry.current) {
            JoeLogger.info('current on ' + this._getCurrentOutlet(entry.instance as IRuntimeContext));

        } else if (entry.parentContext && entry.parentContext.instance ) {
            JoeLogger.info(`child of ${entry.parentContext.instance.contextname} (${JSON.stringify(entry.parentContext.query)})` );
        }
        if (!entry.static && entry.active) {
            let validity = 'past out';
            if (now < entry.validity) {
                validity =
                    'valid for ' +
                    Math.ceil(Math.abs(now.getTime() - entry.validity.getTime()) / 1000) +
                    ' sec';
            }
            JoeLogger.info(validity);
        }
        if (!entry.active) {
            JoeLogger.info('deprecated');
        }

        JoeLogger.endgroup();
    }

    // private _initEntryViewModel(vm: IRuntimeContext): void {
    //     for (const vmEntry of this._vmEntries) {
    //         vmEntry.current = vmEntry.instance === vm;
    //         if (vmEntry.current) {
    //             vmEntry.active = true;
    //             vmEntry.parentContext = undefined;
    //             // if (isArrayAssigned(vmEntry.dependencies)) {
    //             //     vmEntry.dependencies!.forEach((rc) => this._setCurrentParentContext(rc, vm));
    //             // }
    //         }
    //     }
    //     this.onCurrentViewModelChanged.next(vm);
    // }

    // private _setCurrentParentContext(childVm: IRuntimeContext, parentVm: IRuntimeContext): void {
    //     (childVm.entry as RuntimeEntry).parentContext = parentVm;
    //     if (isArrayAssigned((childVm.entry as RuntimeEntry).dependencies)) {
    //         (childVm.entry as RuntimeEntry).dependencies!.forEach((rc) =>
    //             this._setCurrentParentContext(rc, childVm)
    //         );
    //     }
    // }

    private _startGC(): void {
        if (this._ci === undefined && this.doGC) {
            this.doGC = false;
            JoeLogger.log(
                `ViewModelManager._starting GC with period: ${this.GC_PERIOD}`
            );
            this._ci = setInterval(this.gc.bind(this), this.GC_PERIOD);
            JoeLogger.log(`ViewModelManager._started GC with _ci: ${this._ci}`);
        }
    }
}

export function initViewModelManager(config?: ViewModelManagerConfig): void {
    if (ViewModelManager.INSTANCE === undefined) {
        ViewModelManager.INSTANCE = new ViewModelManager(config);
        
    }
}

initViewModelManager();
