import { SocietyData } from "./_type-society";


export function getSociety_SG(): SocietyData {
    return {
        oid: 'sg',
        name: {
            common: 'SG',
            legal: 'Société Générale'
        },
        addresses: [
            {
                oid: 'sg-main',
                kind: 'main',
                city: 'PARIS LA DEFENSE CEDEX',
                num: 17,
                street: 'cours valmy',
                info: 'tour SG'
            },
            {
                oid: 'sg-main_it',
                kind: 'main_it',
                city: 'FONTENAY SOUS BOIS',
                num: 5,
                street: 'av du val de fontenay',
                info: 'imm gaya'
            },
            {
                oid: 'sg-titre_haussman',
                kind: 'titre_haussman',
                city: 'PARIS',
                num: 50,
                street: 'bd haussman',
                info: 'service info Titres exploitation'
            },
            {
                oid: 'sg-grc',
                kind: 'grc',
                city: 'PARIS',
                num: 102,
                street: 'terrasse Boieldieu',
                info: 'GRC-Tour Winterthur '
            }
        ]
    };
}

export function getSociety_AF(): SocietyData {
    return {
        oid: 'af',
        name: {
            common: 'Air France',
            legal: 'Air France'
        },
        addresses: [
            {
                oid: 'af-main',
                kind: 'main',
                city: 'CHARLES DE GAULLE',
                num: 0,
                street: 'Allée du terminal 2'
            },
            {
                oid: 'af-main_it',
                kind: 'main_it',
                city: 'MASSY',
                num: 0,
                street: 'Domaine de Vilgenis',
                info: 'centre informatique'
            },
            {
                oid: 'af-paray',
                kind: 'paray',
                city: 'PARAY VIELLE POSTE CEDEX',
                num: 1,
                street: 'avenue Marechal Devaux'
            }
        ]
    };
}

export function getAllSocieties(): SocietyData[] {
    return [
        getSociety_SG(),
        getSociety_AF()
    ]
}
