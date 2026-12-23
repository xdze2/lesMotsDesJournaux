"""Give words their capitals back: "trump" -> "Trump", "onu" -> "ONU".

The dataset is all lowercase. Rules, in order:
  1. hand-made lists below (acronyms, names that are also common words, recent common words)
  2. the 2016 articles kept from v1, which have their original case
  3. a word missing from v1's French word list is taken for a name
"""
import collections
import functools
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).parent.parent

ACRONYMS = set("""onu otan ps udf rpr pc lo ump fn cgt pcf cfdt urss sncf cio hamas_ cds lcr cpnt mpf olp mnr rda prg
cdu unef anc eta rpf unr spd fln oas fmi mrg cpe pt mrp eelv udr opep pld tva oms edf sfio sfp smic ortf suffr_ gatt rn
nsa fdp ced mba opa mrc psu lr fbi aiea sme usp fnsea dst cia dsk bnp pma npa urc cni ivg fdj cftc psg mpla enron_ akp
flnc csg tgv nasa bp cd kfor csu ue ueo ss nc rer flnks sdece mnef cei tse_ uck pacs_ farc upf mcm fsu fpö gdf iaaf
ei usa dl nf fis cee cncl csa cnt gpra aln fnl grp mfa fnla unita udi lfi nupes_ rgpd umts isf cdi cdd rmi rsa ecu_ bce
fesf dgse ddt ifop snes fo cgc cfe unsa sud_ medef cnpf snpe rpt gal_ ira cbs nbc cnn afp ap upi bbc tf fr_ lcp
arn ogm esb vih adn hlm sicav_ opcvm pib pnb oecd ocde oece omc erp eca eads sfr ratp dcn cea aeg itt ibm amd ge gm
ucr mjs unm upc fpr rpr apec asean aéna uer deug_ iut ena ens hec crs gign raid_ igpn drm tps lci nrj rtl rfo cnra
mlf mld ddr_ sed rfa rau oua uma ocam onuc finul_ minurso fisa cns ufc fplp fatah_ hcr unicef_ unesco_ unrwa cicr
sars_ nft vtc zad lgbt lbd icij nafta alena ttip ceta_ tafta pac daech_ aqmi mnla shiv_ prd pri pan_ pdc psoe pp cid
bcci cob amf ccf uap agf gan_ bnl cic hsbc ubs lvmh ppr psa edm fifa uefa fia ioc nba atp om psv asse losc ol
ipad_ gps gsm sms wap adsl usb dvd vhs ces_ cap_ bac_ zep iufm dcri dgsi rg_ pv qpc csm cnil cnc hadopi sacem dga
sras udc cne azf ids udt eiil uras oea pci uci osce csce ecu ppe ugtt oiac aom afdl mna cge udca giec erap uimm gia ifor
osdh nato fra afd onc cop smig sdn irsn tnp gsk hcn psoe mrap uejf crif licra anpe unedic mgen insee inserm cnrs""".split())
ACRONYMS = {w for w in ACRONYMS if not w.endswith("_")}

# names that are also in the French word list
NAMES = set("""noël pâques pentecôte cannes berlin suez pékin chine gaza hollande damas jean marie bush chypre tripoli japon
brésil congo cuba inde londres mali cachemire somalie zaïre macédoine guinée soudan laurent pierre alain mollet barre
carter benoît blair mark hulot calais lorraine kohl manille claude hersant kremlin havane cresson concorde rabat alsace
canada martine servan patrice messier camus boulin malouines gaillard rené allègre catalogne munich colombo bordeaux
pentagone ulster vienne sidi napoléon nice landes hué sierra porto ivoire jacques ben argentine airbus boeing mans
croisette élysée élysées mao fiat havas tapie khan lai chi san los corse france hue ho paris royan gui_ états
commonwealth hanovre macao malte panama bourges amman coréens_ saturne_ jourdain rhin rhône seine loire bretagne
savoie nord_ occident orient basque_ maroc suisse mir michelin sorbonne grenelle matignon martin robert marcel castex pineau chou
buffet souchon hart jack wallace hua vichy venise jacquet piat spoutnik ariane festina couve viking longuet bey amin
syrte mac yang boulez caroline pasteur lucien louis henri roger""".split())
NAMES = {w for w in NAMES if not w.endswith("_")}

# common words missing from the French word list
COMMON = set("""euro euros covid_ coronavirus déconfinement reconfinement djihadiste djihadistes djihad subprimes taliban
talibans offshore papers_ blacks springboks_ chaine chaines connaitre reconnaitre maitre maitres intersyndicale
biodiversité écotaxe supporteurs supporteur paralympiques paralympique putschistes caucus eurogroupe_ dioxine iphone_
hooligans carpet midterms trader traders airlines motors islamiste privatisation privatisations hydroxychloroquine
masters_ khmers tutsis hutus peshmergas pachtounes tamouls vietcong vietcongs vietminh houthistes moudjahidins maoïstes
sandinistes sandiniste péronistes péroniste tories kosovars mahorais biafrais prorusses prorusse tchadien tchadienne
rwandais rwandaise irakiennes gabonais jordanien yéménite yéménites saoudien saoudienne saoudiens saoudite chypriotes
ivoirien ivoiriens katangais bosniaque bosniaques slovaque slovaques biélorusse biélorusses centrafricain ougandais
rhodésien camerounais burkinabé nigérian nigérians malien maliens nigérien sénégalais guinéen congolaises vtt web
internet blog blogs smartphone smartphones selfie burkini burqa niqab hidjab halal vegan bitcoin blockchain start
streaming podcast mail mails email spam buzz tweet tweets hashtag followers fake news_ migrant euthanasier scooter
vaccinal vaccinale vaccinales antivax pangolin sanitaires cluster clusters quatorzaine distanciel présentiel télétravail
microcéphalie apatridie binationaux binational zadistes black_ el al der von van del di du la le sur altermondialiste
altermondialistes souverainiste souverainistes frontiste frontistes lepéniste lepénistes macroniste macronistes
sarkozyste sarkozystes chiraquien mitterrandien balladurien balladuriens juppéiste fillonistes gaullien écolo écolos
bobo bobos beurs beur banlieusards hip_ hop rap techno rave house_ remix sitcom prime talk show loft_ casting coach
raffarinade démondialisation délocalisations délocalisation surendettement stagflation déréglementation recapitalisation
maitrise entrainé entrainement entraineur entraineurs enchainé ambiguité naiveté règlementation leadeur leadeurs coaching
audiovisuelle audiovisuelles anticasseurs timorais jamaïcain jamaïcaine oranais constantinois bengalais moluquois courriel
eurosceptiques eurodéputés eurodéputé bioéthique amiantage cocaine subsidiarité quenelle quenelles interaméricaine cuménique
hydroalcoolique rançongiciel rançongiciels perestroïka judaïsme titrisation stock options trading swap warrants junk bonds hedge funds golden sub_ too mondialisation multipolaire""".split())
COMMON = {w for w in COMMON if not w.endswith("_")}

SPECIAL = {"covid": "Covid", "xi": "Xi", "iphone": "iPhone", "ipad": "iPad", "mccain": "McCain", "mcdonald": "McDonald",
           "mcnamara": "McNamara", "macarthur": "MacArthur", "mme": "Mme", "mgr": "Mgr", "dr": "Dr", "gb": "GB",
           "daech": "Daech", "adsl": "ADSL", "nupes": "Nupes", "sri": "Sri", "ltd": "Ltd", "st": "St", "mr": "Mr",
           "xixe": "XIXe", "xviiie": "XVIIIe", "xxe": "XXe", "xxie": "XXIe", "xvie": "XVIe", "xviie": "XVIIe"}
# abbreviations of election tables and broken words: not shown on the wall
HIDDEN = set("""circ adj ext diss dém rég gén aut loc soc cons ét ép eõ int suppl mun rad cuménique bis ter cf voir art ex suffr ae abst tch austr srinf élim daté reperes tél
             coeur coeurs oeil soeur soeurs moeurs manoeuvre manoeuvres""".split())
ROMAN = re.compile(r"(x{0,3})(ix|iv|v?i{0,3})")
COMMON_ENDING = re.compile(r".{4,}(istes?|ismes?|isations?|iennes?|iens|phobes?|phobie|logues?|logie|graphie|ements?|"
                           r".{2}(tions?|ités?|iques|ants|aires|eurs|ées|isés?|ables|uel(le)?s?|ais|aises?)|trices?|euses?|ateurs?|ologiques?|matiques?|istiques?|nautes?|cides?|homa(l|le|les|ux))")

# "œ" was printed "oe" from 1987 on, so these words look new that year
OE_WORDS = set("voeu voeux choeur choeurs oeuf oeufs boeuf boeufs noeud noeuds oecuménique oecuméniques".split())


def seen_in_2016():
    """Case of the words found inside sentences of v1's archived articles."""
    seen = collections.defaultdict(collections.Counter)
    for path in (ROOT / "dataRssAvant6avril").glob("*.json"):
        for post in json.loads(path.read_text(encoding="utf-8")).values():
            text = post.get("description") or post.get("summary") or ""
            if isinstance(text, dict):
                text = text.get("#text") or ""
            for part in (post.get("title") or "", text):
                part = re.sub(r"<[^>]*>", " ", part)
                for m in re.finditer(r"(?<=[a-zà-ÿ,] )(?:[ldLD]['’])?([A-Za-zÀ-ÿœŒ-]+)", part):
                    for x in m.group(1).split("-"):
                        seen[x.lower()][x] += 1
    return seen


def make_caser():
    words = (ROOT / "listesMots_fr/liste_mots_utf8.txt").read_text(encoding="utf-8").splitlines()
    french = {line.split("\t")[0] for line in words} | COMMON
    french |= {w.replace("oe", "œ") for w in french if "oe" in w}
    seen = seen_in_2016()

    @functools.cache
    def label(w):
        if w in SPECIAL:
            return SPECIAL[w]
        if w in ACRONYMS:
            return w.upper()
        if w in NAMES:
            return w[0].upper() + w[1:]
        if w in COMMON:
            return w
        known = w in french
        if not known and ROMAN.fullmatch(w):
            return w.upper()
        if (forms := seen.get(w)) and (n := sum(forms.values())) >= 5:
            best, k = forms.most_common(1)[0]
            if k / n >= (0.95 if known else 0.7) and not (known and best.isupper()):
                return best
        if known:
            return w
        for end in ("s", "e", "es", "x"):      # plural or feminine of a French word
            if w.endswith(end) and len(w) - len(end) >= 4 and w[:-len(end)] in french:
                return w
        if COMMON_ENDING.fullmatch(w):
            return w
        if len(w) <= 5 and not re.search(r"[aeiouyà-ÿœ]", w):
            return w.upper()
        return "-".join(p[:1].upper() + p[1:] for p in w.split("-"))

    return label


if __name__ == "__main__":
    import sys
    label = make_caser()
    print(" ".join(label(w) for w in sys.argv[1:] or sys.stdin.read().split()))
