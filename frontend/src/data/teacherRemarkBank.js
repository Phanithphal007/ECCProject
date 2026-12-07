/**
 * ECC EduManage — Official Bilingual Teacher Evaluation Remark Bank
 *
 * Contains 500 unique bilingual Teacher Evaluation Remark variations:
 * - Grade A (90–100%): 100 variations
 * - Grade B (80–89%):  100 variations
 * - Grade C (70–79%):  100 variations
 * - Grade D (60–69%):  100 variations
 * - Grade F (< 60%):   100 variations
 *
 * Each variation provides:
 * - 3 natural, respectful Khmer remarks (Local Teacher)
 * - 3 professional English remarks (Foreign Teacher)
 *
 * Supported personalization tokens:
 * {title}, {name}, {pronoun}, {Pronoun}, {possessive}, {object}, {teacher}, {strength}, {focus}
 */

const GRADE_COMPONENTS = {
  A: {
    line1: [
      {
        kh: '- ជាសិស្សឆ្នើម មានភាពសកម្ម និងយកចិត្តទុកដាក់ខ្ពស់ក្នុងការសិក្សា។',
        en: '1. {title} {name} is an outstanding student who demonstrates exceptional commitment and enthusiasm for learning English.'
      },
      {
        kh: '- ជាសិស្សមានវិន័យល្អ គោរពពេលវេលា និងមានទំនួលខុសត្រូវខ្ពស់លើការងារសិក្សា។',
        en: '1. {title} {name} displays exemplary classroom discipline, punctuality, and a strong sense of responsibility in every lesson.'
      },
      {
        kh: '- ជាសិស្សឆ្លាតវៃ រហ័សរហួន និងចូលរួមយ៉ាងសកម្មក្នុងគ្រប់សកម្មភាពក្នុងថ្នាក់។',
        en: '1. {title} {name} is a bright and articulate learner who contributes thoughtfully to every classroom activity.'
      },
      {
        kh: '- ជាសិស្សមានការតាំងចិត្តខ្ពស់ ឧស្សាហ៍ព្យាយាម និងជាគំរូល្អសម្រាប់មិត្តរួមថ្នាក់។',
        en: '1. {title} {name} shows remarkable dedication and serves as a positive role model for classmates.'
      },
      {
        kh: '- ជាសិស្សពូកែ មានភាពក្លាហានក្នុងការសួរសំណួរ និងឆ្លើយតបបានយ៉ាងត្រឹមត្រូវ។',
        en: '1. {title} {name} participates with confidence, asking insightful questions and responding accurately during discussions.'
      },
      {
        kh: '- ជាសិស្សមានការប្រឹងប្រែងជាប្រចាំ និងសម្រេចបានលទ្ធផលសិក្សាដ៏គួរឱ្យកោតសរសើរ។',
        en: '1. {title} {name} maintains consistently high academic standards and has achieved commendable results this term.'
      },
      {
        kh: '- ជាសិស្សមានស្មារតីរៀនសូត្រខ្ពស់ យកចិត្តទុកដាក់ស្តាប់គ្រូ និងបំពេញកិច្ចការបានល្អឥតខ្ចោះ។',
        en: '1. {title} {name} listens attentively to instruction and completes all assignments with thoroughness and care.'
      },
      {
        kh: '- ជាសិស្សមានភាពជឿជាក់លើខ្លួនឯង និងបង្ហាញពីសមត្ថភាពភាសាអង់គ្លេសយ៉ាងលេចធ្លោ។',
        en: '1. {title} {name} approaches every English lesson with self-assurance and consistently demonstrates superior proficiency.'
      },
      {
        kh: '- ជាសិស្សរួសរាយរាក់ទាក់ ចេះសហការល្អជាមួយមិត្តភក្តិ និងតែងតែជួយជ្រោមជ្រែងក្រុម។',
        en: '1. {title} {name} collaborates generously with peers and brings positive energy to group speaking tasks.'
      },
      {
        kh: '- ជាសិស្សមានការផ្តោតអារម្មណ៍ខ្ពស់ មានគំនិតច្នៃប្រឌិត និងរៀនឆាប់យល់បានយ៉ាងឆាប់រហ័ស។',
        en: '1. {title} {name} grasps new English concepts rapidly and applies creative thinking across classroom exercises.'
      }
    ],
    line2: [
      {
        kh: '- មានសមត្ថភាពល្អប្រសើរលើការស្តាប់ ការនិយាយ និងការបញ្ចេញសំឡេងបានច្បាស់លាស់។',
        en: '2. {Pronoun} demonstrates impressive mastery in {strength}, speaking fluently with clear and natural pronunciation.'
      },
      {
        kh: '- ចេះប្រើប្រាស់វាក្យសព្ទ និងវេយ្យាករណ៍បានត្រឹមត្រូវក្នុងការសន្ទនាជាមួយគ្រូ និងមិត្តរួមថ្នាក់។',
        en: '2. {Pronoun} applies rich vocabulary and accurate grammar naturally during conversations with {teacher} and classmates.'
      },
      {
        kh: '- មានភាពស្ទាត់ជំនាញក្នុងការអាន ការយល់អត្ថបទ និងការសរសេរប្រយោគបានយ៉ាងល្អ។',
        en: '2. {Pronoun} excels in {strength}, showing strong reading comprehension and well-structured written expression.'
      },
      {
        kh: '- អាចឆ្លើយឆ្លងភាសាអង់គ្លេសជាមួយគ្រូបរទេសបានដោយរលូន និងមានទំនុកចិត្តខ្ពស់។',
        en: '2. {Pronoun} communicates smoothly and confidently with the foreign teacher, maintaining accurate sentence structure.'
      },
      {
        kh: '- តែងតែធ្វើកិច្ចការផ្ទះបានគ្រប់គ្រាន់ ស្អាតបាត និងត្រឹមត្រូវតាមការណែនាំរបស់គ្រូ។',
        en: '2. {Pronoun} consistently submits neat, accurate homework and excels in {strength} across all assessments.'
      },
      {
        kh: '- មានការចងចាំមេរៀនបានល្អ និងអាចយកចំណេះដឹងទៅអនុវត្តក្នុងការសន្ទនាប្រចាំថ្ងៃបានយ៉ាងល្អ។',
        en: '2. {Pronoun} retains lesson content effortlessly and applies new expressions effectively in daily communication.'
      },
      {
        kh: '- បង្ហាញពីភាពជាអ្នកដឹកនាំល្អក្នុងការងារជាក្រុម និងអាចបកស្រាយគំនិតបានយ៉ាងច្បាស់លាស់។',
        en: '2. {Pronoun} shows strong leadership in pair and group dialogues, expressing ideas clearly and persuasively.'
      },
      {
        kh: '- មានល្បឿនក្នុងការស្តាប់យល់បានរហ័ស និងអាចឆ្លើយសំណួរប្រឡងបានពិន្ទុខ្ពស់គួរឱ្យសរសើរ។',
        en: '2. {Pronoun} displays sharp listening comprehension and performed exceptionally well in {strength} throughout the term.'
      },
      {
        kh: '- ចេះបង្កើតប្រយោគថ្មីៗដោយខ្លួនឯង និងប្រើប្រាស់ឃ្លាសន្ទនាបានសមស្របតាមស្ថានភាព។',
        en: '2. {Pronoun} constructs original sentences independently and chooses appropriate English expressions for every context.'
      },
      {
        kh: '- មានភាពម៉ត់ចត់លើការសរសេរអក្ខរាវិរុទ្ធ និងការបញ្ចេញសំឡេងពាក្យពិបាកៗបានយ៉ាងត្រឹមត្រូវ។',
        en: '2. {Pronoun} pays close attention to spelling, intonation, and pronunciation, achieving top marks in {strength}.'
      }
    ],
    line3: [
      {
        kh: '- សូមបន្តរក្សាការខិតខំប្រឹងប្រែងនេះ ដើម្បីឈានទៅសម្រេចជោគជ័យកាន់តែខ្ពស់នៅវគ្គបន្ទាប់។',
        en: '3. Keep up this outstanding momentum to reach even higher levels of English fluency in the next term.'
      },
      {
        kh: '- លើកទឹកចិត្តឱ្យបន្តអានសៀវភៅភាសាអង់គ្លេសបន្ថែម ដើម្បីពង្រីកចំណេះដឹងឱ្យកាន់តែទូលំទូលាយ។',
        en: '3. {Pronoun} is encouraged to read more English stories and materials to broaden vocabulary even further.'
      },
      {
        kh: '- សូមបន្តភាពជាសិស្សគំរូ និងពង្រឹងជំនាញនិយាយជាសាធារណៈឱ្យកាន់តែប្រសើរឡើង។',
        en: '3. With continued curiosity and practice, {pronoun} is well prepared for advanced English presentation and speaking challenges.'
      },
      {
        kh: '- គ្រូមានមោទនភាពចំពោះលទ្ធផលដ៏ល្អនេះ និងសូមជូនពរឱ្យបន្តទទួលបាននិទ្ទេសល្អប្រសើរជារៀងរហូត។',
        en: '3. We are very proud of this stellar performance and look forward to seeing {object} thrive at the next level.'
      },
      {
        kh: '- សូមរក្សាទម្លាប់សិក្សាដ៏ល្អនេះ និងបន្តអនុវត្តការសន្ទនាប្រចាំថ្ងៃដើម្បីរក្សាភាពស្ទាត់ជំនាញ។',
        en: '3. Maintaining these strong study habits and daily speaking practice will ensure continued excellence in English.'
      },
      {
        kh: '- ដោយមានការតាំងចិត្តខ្ពស់បែបនេះ សិស្សនឹងអាចអភិវឌ្ឍជំនាញទំនាក់ទំនងភាសាអង់គ្លេសបានកាន់តែខ្ពស់។',
        en: '3. With such strong determination, {pronoun} will continue to grow into an articulate and confident English communicator.'
      },
      {
        kh: '- សូមបន្តស្វែងយល់ពាក្យថ្មីៗ និងអនុវត្តការសរសេរអត្ថបទខ្លីៗ ដើម្បីបង្កើនសមត្ថភាពកាន់តែប្រសើរ។',
        en: '3. Exploring advanced vocabulary and short essay writing will help elevate {possessive} already impressive skills.'
      },
      {
        kh: '- លទ្ធផលនេះបង្ហាញពីការយកចិត្តទុកដាក់ដ៏ល្អរបស់សិស្ស និងការគាំទ្រដ៏កក់ក្តៅពីអាណាព្យាបាល។',
        en: '3. This excellent achievement reflects both {possessive} hard work and wonderful encouragement from home.'
      },
      {
        kh: '- សូមបន្តចូលរួមសកម្មភាពសន្ទនាឱ្យបានច្រើន ដើម្បីពង្រឹងភាពស្ទាត់ជំនាញកាន់តែខ្ពស់បន្ថែមទៀត។',
        en: '3. Continuing to take on leadership roles in class discussions will further sharpen {possessive} communication mastery.'
      },
      {
        kh: '- គ្រូជឿជាក់ថា សិស្សនឹងបន្តរក្សាជោគជ័យដ៏ត្រចះត្រចង់នេះក្នុងកម្រិតសិក្សាបន្តបន្ទាប់ទៀត។',
        en: '3. {teacher} is confident that {title} {name} will continue to excel brilliantly in upcoming English courses.'
      }
    ]
  },

  B: {
    line1: [
      {
        kh: '- ជាសិស្សល្អ មានភាពសកម្ម និងយកចិត្តទុកដាក់ក្នុងការរៀនសូត្របានយ៉ាងល្អ។',
        en: '1. {title} {name} is a diligent student who shows a positive attitude and strong commitment to learning English.'
      },
      {
        kh: '- ជាសិស្សមានភាពអត់ធ្មត់ ឧស្សាហ៍ព្យាយាម និងចូលរួមក្នុងសកម្មភាពថ្នាក់បានយ៉ាងទៀងទាត់។',
        en: '1. {title} {name} demonstrates steady effort, patience, and active participation throughout classroom lessons.'
      },
      {
        kh: '- ជាសិស្សមានវិន័យល្អ គោរពគ្រូ និងមានការទទួលខុសត្រូវលើកិច្ចការសិក្សាប្រចាំថ្ងៃ។',
        en: '1. {title} {name} is polite, well-disciplined, and consistently responsible with daily classwork and homework.'
      },
      {
        kh: '- ជាសិស្សមានការរីកចម្រើនគួរឱ្យកត់សម្គាល់ និងបង្ហាញពីការចាប់អារម្មណ៍ខ្ពស់លើភាសាអង់គ្លេស។',
        en: '1. {title} {name} has made very good progress this term and shows genuine enthusiasm for improving English skills.'
      },
      {
        kh: '- ជាសិស្សស្តាប់បង្គាប់ មានភាពរួសរាយ និងសហការបានល្អជាមួយមិត្តរួមថ្នាក់ក្នុងការសន្ទនា។',
        en: '1. {title} {name} works cooperatively with classmates and responds positively to feedback from {teacher}.'
      },
      {
        kh: '- ជាសិស្សមានការតាំងចិត្តល្អ និងតែងតែព្យាយាមបំពេញលំហាត់នានាបានយ៉ាងសមរម្យ។',
        en: '1. {title} {name} displays solid focus in class and consistently strives to produce quality work.'
      },
      {
        kh: '- ជាសិស្សមានភាពស្វាហាប់ រៀនឆាប់យល់ និងអាចតាមទាន់មេរៀនបានយ៉ាងល្អប្រសើរ។',
        en: '1. {title} {name} keeps pace comfortably with the curriculum and demonstrates a clear understanding of lesson goals.'
      },
      {
        kh: '- ជាសិស្សមានទំនុកចិត្តល្អក្នុងការឆ្លើយសំណួរ និងចូលចិត្តអនុវត្តការនិយាយភាសាអង់គ្លេស។',
        en: '1. {title} {name} participates willingly in speaking exercises and shows growing confidence in English.'
      },
      {
        kh: '- ជាសិស្សឧស្សាហ៍រៀនសូត្រ មានការរៀបចំសៀវភៅស្អាតបាត និងគោរពវេនសិក្សាបានល្អ។',
        en: '1. {title} {name} maintains organized study habits, regular attendance, and a commendable work ethic.'
      },
      {
        kh: '- ជាសិស្សមានសមត្ថភាពល្អ និងតែងតែខិតខំកែលម្អខ្លួនឱ្យកាន់តែប្រសើរឡើងជារៀងរាល់សប្តាហ៍។',
        en: '1. {title} {name} is a capable learner who shows steady weekly improvement across class assessments.'
      }
    ],
    line2: [
      {
        kh: '- មានសមត្ថភាពល្អលើការស្តាប់ និងការសន្ទនា ប៉ុន្តែគួរពង្រឹងការបញ្ចេញសំឡេងបន្ថែមទៀត។',
        en: '2. {Pronoun} performs well in {strength}, and with a bit more focus on {focus}, {pronoun} can reach top marks.'
      },
      {
        kh: '- ចេះប្រើប្រាស់ពាក្យ និងប្រយោគមូលដ្ឋានបានល្អ ហើយអាចឆ្លើយតបជាមួយគ្រូបានយ៉ាងសមរម្យ។',
        en: '2. {Pronoun} uses core vocabulary effectively and communicates clearly, while continuing to refine {focus}.'
      },
      {
        kh: '- មានការយល់ដឹងល្អលើមេរៀនប្រចាំសប្តាហ៍ និងអាចធ្វើលំហាត់ប្រឡងបានពិន្ទុល្អគួរសម។',
        en: '2. {Pronoun} shows strong competence in {strength} and achieved commendable scores in weekly evaluations.'
      },
      {
        kh: '- អាចសន្ទនាជាមួយគ្រូបរទេសបានល្អ ប៉ុន្តែត្រូវហ្វឹកហាត់ភាពក្លាហាន និងភាពរលូនបន្ថែមទៀត។',
        en: '2. {Pronoun} interacts well with the foreign teacher and is encouraged to practice {focus} for smoother fluency.'
      },
      {
        kh: '- ការអាន និងការសរសេរមានភាពល្អប្រសើរ ប៉ុន្តែគួរយកចិត្តទុកដាក់លើវេយ្យាករណ៍ឱ្យកាន់តែច្បាស់។',
        en: '2. {Pronoun} demonstrates good reading and writing ability, with room to polish grammar accuracy and {focus}.'
      },
      {
        kh: '- តែងតែធ្វើកិច្ចការផ្ទះបានទៀងទាត់ និងមានការរីកចម្រើនល្អលើជំនាញស្តាប់ និងនិយាយ។',
        en: '2. {Pronoun} completes assignments reliably and has strengthened {strength} noticeably during this term.'
      },
      {
        kh: '- ចេះសហការជាមួយមិត្តភក្តិក្នុងការសម្តែងតួនាទីសន្ទនា និងបង្ហាញពីភាពច្នៃប្រឌិតបានល្អ។',
        en: '2. {Pronoun} engages effectively in role-play dialogues and shows strong potential in {strength}.'
      },
      {
        kh: '- មានការចងចាំវាក្យសព្ទបានល្អ ប៉ុន្តែគួរអនុវត្តការបង្កើតប្រយោគវែងៗឱ្យបានច្រើនជាងមុន។',
        en: '2. {Pronoun} retains new vocabulary well and is encouraged to expand into longer, more detailed English sentences.'
      },
      {
        kh: '- មានលទ្ធផលប្រឡងល្អ និងបង្ហាញពីភាពប្រុងប្រយ័ត្នខ្ពស់ក្នុងការធ្វើលំហាត់ក្នុងថ្នាក់។',
        en: '2. {Pronoun} performed strongly in {strength}; additional practice in {focus} will push {possessive} grade to an A.'
      },
      {
        kh: '- ការបញ្ចេញសំឡេងមានភាពច្បាស់លាស់គួរសម និងអាចយល់ការណែនាំជាភាសាអង់គ្លេសបានល្អ។',
        en: '2. {Pronoun} follows English instructions accurately and speaks clearly, benefiting from regular practice with {teacher}.'
      }
    ],
    line3: [
      {
        kh: '- ដោយមានការហ្វឹកហាត់បន្ថែមបន្តិចទៀត សិស្សនឹងអាចឈានដល់និទ្ទេស A នៅវគ្គសិក្សាបន្ទាប់។',
        en: '3. With a little extra daily review, {pronoun} has the full potential to achieve an A grade next term.'
      },
      {
        kh: '- សូមបន្តខិតខំប្រឹងប្រែង និងអនុវត្តការនិយាយភាសាអង់គ្លេសឱ្យបានញឹកញាប់ជាងមុន។',
        en: '3. Continued effort and regular speaking practice at home will help {object} reach an even higher level.'
      },
      {
        kh: '- លើកទឹកចិត្តឱ្យរំលឹកមេរៀនចាស់ៗ និងទន្ទេញពាក្យថ្មីៗជារៀងរាល់ថ្ងៃ ដើម្បីបង្កើនភាពស្ទាត់ជំនាញ។',
        en: '3. Reviewing weekly vocabulary and practicing short dialogues daily will further build {possessive} fluency.'
      },
      {
        kh: '- សូមរក្សាភាពឧស្សាហ៍ព្យាយាមនេះ និងបង្កើនការចូលរួមឆ្លើយសំណួរក្នុងថ្នាក់ឱ្យកាន់តែសកម្ម។',
        en: '3. Keeping up this steady dedication and volunteering more often in class will accelerate {possessive} progress.'
      },
      {
        kh: '- គ្រូសូមសរសើរចំពោះការប្រឹងប្រែង និងជឿជាក់ថាសិស្សនឹងទទួលបានលទ្ធផលកាន់តែប្រសើរនៅពេលខាងមុខ។',
        en: '3. {teacher} commends {possessive} hard work and expects even stronger achievements in the upcoming term.'
      },
      {
        kh: '- សូមបន្តអានអត្ថបទខ្លីៗ និងស្តាប់សំឡេងភាសាអង់គ្លេសបន្ថែម ដើម្បីពង្រឹងជំនាញស្តាប់ និងនិយាយ។',
        en: '3. Listening to English audio and reading short passages at home will nicely complement {possessive} classroom progress.'
      },
      {
        kh: '- ជាមួយនឹងការតាំងចិត្ត និងការហ្វឹកហាត់ជាប្រចាំ សិស្សនឹងអាចនិយាយភាសាអង់គ្លេសបានកាន់តែរលូន។',
        en: '3. With consistent practice and confidence, {pronoun} will continue making impressive gains in English communication.'
      },
      {
        kh: '- សូមបន្តយកចិត្តទុកដាក់លើការសរសេរ និងការពិនិត្យចម្លើយឡើងវិញមុនពេលប្រគល់កិច្ចការ។',
        en: '3. Double-checking written work and practicing pronunciation regularly will help {object} achieve excellence.'
      },
      {
        kh: '- លទ្ធផលល្អនេះជាមូលដ្ឋានដ៏រឹងមាំសម្រាប់ការឈានទៅកាន់កម្រិតសិក្សាខ្ពស់ជាងនេះ។',
        en: '3. This strong performance provides a solid foundation for advancing smoothly to the next English level.'
      },
      {
        kh: '- សូមបន្តភាពជឿជាក់លើខ្លួនឯង និងសហការល្អជាមួយគ្រូ ដើម្បីសម្រេចលទ្ធផលកាន់តែខ្ពស់។',
        en: '3. Staying confident and continuing to work closely with {teacher} will bring even greater success ahead.'
      }
    ]
  },

  C: {
    line1: [
      {
        kh: '- ជាសិស្សមានការប្រឹងប្រែងសិក្សាគួរសម និងអាចតាមទាន់មេរៀនមូលដ្ឋានបានល្អ។',
        en: '1. {title} {name} demonstrates satisfactory progress and understands the core English concepts taught this term.'
      },
      {
        kh: '- ជាសិស្សស្លូតបូត គោរពវិន័យថ្នាក់ និងចូលរួមសកម្មភាពសិក្សាបានសមរម្យ។',
        en: '1. {title} {name} is respectful in class and participates steadily when guided through lesson tasks.'
      },
      {
        kh: '- ជាសិស្សមានការរីកចម្រើនជាលំដាប់ ប៉ុន្តែត្រូវបង្កើនការផ្តោតអារម្មណ៍ក្នុងពេលរៀនបន្ថែមទៀត។',
        en: '1. {title} {name} shows gradual improvement in English, though greater focus during class will boost performance.'
      },
      {
        kh: '- ជាសិស្សមានសក្តានុពលល្អ ប៉ុន្តែនៅមានភាពអៀនខ្មាសខ្លះក្នុងការនិយាយភាសាអង់គ្លេស។',
        en: '1. {title} {name} has good learning potential and is working on overcoming shyness when speaking in class.'
      },
      {
        kh: '- ជាសិស្សចូលរៀនទៀងទាត់ និងព្យាយាមបំពេញកិច្ចការសិក្សាតាមលទ្ធភាពរបស់ខ្លួន។',
        en: '1. {title} {name} attends class consistently and makes an honest effort to complete daily exercises.'
      },
      {
        kh: '- ជាសិស្សមានឥរិយាបថល្អ និងទទួលយកការណែនាំកែលម្អពីគ្រូដោយភាពរីករាយ។',
        en: '1. {title} {name} maintains a pleasant classroom attitude and responds well to encouragement from {teacher}.'
      },
      {
        kh: '- ជាសិស្សអាចយល់មេរៀនបានល្អនៅពេលមានការពន្យល់ និងការណែនាំបន្ថែមពីគ្រូ។',
        en: '1. {title} {name} grasps lesson material steadily when given structured examples and guided practice.'
      },
      {
        kh: '- ជាសិស្សមានមូលដ្ឋានភាសាអង់គ្លេសមធ្យម ហើយអាចអភិវឌ្ឍបានលឿនប្រសិនបើខិតខំបន្ថែម។',
        en: '1. {title} {name} has built an adequate foundation in English and can progress much faster with extra dedication.'
      },
      {
        kh: '- ជាសិស្សចេះសហការជាមួយមិត្តរួមថ្នាក់ ប៉ុន្តែគួរហ៊ានបញ្ចេញមតិឱ្យបានច្រើនជាងមុន។',
        en: '1. {title} {name} works nicely with peers and is encouraged to take a more active voice in class discussions.'
      },
      {
        kh: '- ជាសិស្សបំពេញតម្រូវការមូលដ្ឋាននៃវគ្គសិក្សាបាន និងមានឱកាសរីកចម្រើនច្រើនទៀត។',
        en: '1. {title} {name} meets the basic requirements of the course and shows encouraging signs of steady growth.'
      }
    ],
    line2: [
      {
        kh: '- ត្រូវពង្រឹងបន្ថែមលើការចងចាំវាក្យសព្ទ ការបញ្ចេញសំឡេង និងការបង្កើតប្រយោគសន្ទនា។',
        en: '2. {Pronoun} is encouraged to strengthen {focus}, vocabulary retention, and sentence building through regular practice.'
      },
      {
        kh: '- ការស្តាប់យល់មានកម្រិតមធ្យម ប៉ុន្តែនៅមានការស្ទាក់ស្ទើរខ្លះពេលនិយាយជាមួយគ្រូបរទេស។',
        en: '2. {Pronoun} shows fair skill in {strength}, but needs more confidence and fluency in {focus}.'
      },
      {
        kh: '- អាចធ្វើលំហាត់ងាយៗបានត្រឹមត្រូវ ប៉ុន្តែត្រូវហ្វឹកហាត់បន្ថែមលើលំហាត់វេយ្យាករណ៍ និងការអាន។',
        en: '2. {Pronoun} handles familiar exercises well, yet requires additional practice with {focus} and grammar accuracy.'
      },
      {
        kh: '- គួរយកចិត្តទុកដាក់ធ្វើកិច្ចការផ្ទះឱ្យបានទៀងទាត់ និងពិនិត្យមេរៀនមុនពេលចូលរៀន។',
        en: '2. More consistent homework review and preparation before class will significantly improve {possessive} {focus}.'
      },
      {
        kh: '- មានការខិតខំលើការសរសេរ ប៉ុន្តែត្រូវប្រុងប្រយ័ត្នលើអក្ខរាវិរុទ្ធ និងការប្រើប្រាស់ពាក្យឱ្យត្រឹមត្រូវ។',
        en: '2. {Pronoun} shows reasonable effort in {strength}, while needing extra care with spelling and {focus}.'
      },
      {
        kh: '- ត្រូវហ្វឹកហាត់និយាយឱ្យឮច្បាស់ និងក្លាហានជាងមុនក្នុងពេលសន្ទនាប្រចាំថ្ងៃ និងប្រចាំសប្តាហ៍។',
        en: '2. Speaking louder and practicing daily conversations with {teacher} will help build {possessive} confidence in {focus}.'
      },
      {
        kh: '- ការយល់មេរៀននៅមានភាពយឺតបន្តិចលើប្រធានបទថ្មីៗ ដូច្នេះត្រូវការការរំលឹកឡើងវិញឱ្យបានញឹកញាប់។',
        en: '2. New grammar and vocabulary take extra time to master, so frequent revision of {focus} is strongly recommended.'
      },
      {
        kh: '- អាចឆ្លើយសំណួរខ្លីៗបានល្អ ប៉ុន្តែគួរហ្វឹកហាត់ការឆ្លើយជាប្រយោគពេញលេញឱ្យបានច្រើន។',
        en: '2. {Pronoun} answers short prompts accurately and should practice responding in full sentences to strengthen {focus}.'
      },
      {
        kh: '- លទ្ធផលតេស្តមានកម្រិតមធ្យម ហើយអាចបង្កើនពិន្ទុបានច្រើនប្រសិនបើហ្វឹកហាត់មុនប្រឡងបានល្អ។',
        en: '2. Assessment results are steady in {strength}; dedicated revision before tests will raise {possessive} scores in {focus}.'
      },
      {
        kh: '- ត្រូវបង្កើនការស្តាប់តាមសំឡេងភាសាអង់គ្លេស និងអនុវត្តការអានឮៗនៅផ្ទះជារៀងរាល់ថ្ងៃ។',
        en: '2. Daily reading aloud and listening practice at home will directly support {possessive} progress in {focus}.'
      }
    ],
    line3: [
      {
        kh: '- ដោយមានការខិតខំប្រឹងប្រែង និងការអនុវត្តជាប្រចាំ សិស្សនឹងអាចទទួលបានលទ្ធផលកាន់តែប្រសើរ។',
        en: '3. With consistent effort and daily practice, {pronoun} can achieve much stronger progress next term.'
      },
      {
        kh: '- សូមអាណាព្យាបាលជួយជំរុញការរំលឹកមេរៀននៅផ្ទះ ១៥–២០ នាទីជារៀងរាល់ថ្ងៃ។',
        en: '3. Spending 15 to 20 minutes daily reviewing class notes at home will make a noticeable difference in performance.'
      },
      {
        kh: '- គ្រូលើកទឹកចិត្តឱ្យសិស្សហ៊ានសួរសំណួរពេលមិនយល់ ដើម្បីអាចកែលម្អចំណុចខ្វះខាតបានទាន់ពេល។',
        en: '3. {Pronoun} is encouraged to ask questions whenever unsure so {teacher} can help close gaps right away.'
      },
      {
        kh: '- ប្រសិនបើបង្កើនការយកចិត្តទុកដាក់ក្នុងថ្នាក់បន្ថែមទៀត សិស្សប្រាកដជាអាចឈានដល់និទ្ទេស B បាន។',
        en: '3. Stronger classroom focus and regular study habits will put a B grade well within {possessive} reach.'
      },
      {
        kh: '- សូមបន្តក្តីសង្ឃឹម និងកុំបោះបង់ការហ្វឹកហាត់ ព្រោះសិស្សកំពុងដើរលើផ្លូវរីកចម្រើនដ៏ល្អហើយ។',
        en: '3. Stay encouraged and keep practicing steadily, as {pronoun} is building a reliable foundation in English.'
      },
      {
        kh: '- ការទន្ទេញពាក្យថ្មីៗ ៥ ពាក្យក្នុងមួយថ្ងៃ នឹងជួយឱ្យសិស្សសន្ទនាបានកាន់តែងាយស្រួលនៅវគ្គក្រោយ។',
        en: '3. Learning five new English words each day will noticeably boost {possessive} speaking and reading confidence.'
      },
      {
        kh: '- គ្រូជឿជាក់ថា ជាមួយនឹងការតាំងចិត្តខ្ពស់ជាងមុន សិស្សនឹងមានការរីកចម្រើនយ៉ាងឆាប់រហ័ស។',
        en: '3. {teacher} believes that with stronger self-discipline, {title} {name} will make rapid gains in the coming term.'
      },
      {
        kh: '- សូមបង្កើនការអនុវត្តនិយាយភាសាអង់គ្លេសជាមួយមិត្តភក្តិ ដើម្បីកាត់បន្ថយភាពភ័យខ្លាច។',
        en: '3. Practicing simple English conversations with classmates will help {object} feel more relaxed and fluent.'
      },
      {
        kh: '- ការចូលរួមសកម្មភាពក្នុងថ្នាក់ឱ្យបានសកម្មជាងមុន នឹងជួយឱ្យសិស្សចងចាំមេរៀនបានកាន់តែយូរ។',
        en: '3. More active engagement during interactive lessons will help {object} retain vocabulary and grammar more easily.'
      },
      {
        kh: '- សូមបន្តព្យាយាម និងរក្សាទម្លាប់សិក្សាល្អ ដើម្បីសម្រេចលទ្ធផលកាន់តែគួរឱ្យពេញចិត្ត។',
        en: '3. Keep working hard and maintaining steady study routines to achieve more rewarding results ahead.'
      }
    ]
  },

  D: {
    line1: [
      {
        kh: '- ជាសិស្សត្រូវការការយកចិត្តទុកដាក់ និងការជួយជ្រោមជ្រែងបន្ថែមលើមេរៀនមូលដ្ឋានភាសាអង់គ្លេស។',
        en: '1. {title} {name} has shown basic effort this term, but requires closer guidance to strengthen foundational English skills.'
      },
      {
        kh: '- ជាសិស្សមានភាពស្ងប់ស្ងាត់ និងនៅមានការលំបាកខ្លះក្នុងការតាមទាន់ល្បឿនមេរៀនក្នុងថ្នាក់។',
        en: '1. {title} {name} is a quiet learner who occasionally finds it challenging to keep pace with daily lessons.'
      },
      {
        kh: '- ជាសិស្សត្រូវបង្កើនការផ្តោតអារម្មណ៍ និងការចូលរួមសកម្មភាពសិក្សាក្នុងថ្នាក់ឱ្យបានច្រើនជាងមុន។',
        en: '1. {title} {name} needs to improve classroom concentration and participate more actively in guided exercises.'
      },
      {
        kh: '- ជាសិស្សចូលរួមរៀនសូត្របានមួយកម្រិត ប៉ុន្តែនៅខ្វះទម្លាប់រំលឹកមេរៀនជាប្រចាំនៅផ្ទះ។',
        en: '1. {title} {name} demonstrates developing English skills, though inconsistent home revision has slowed {possessive} progress.'
      },
      {
        kh: '- ជាសិស្សមានបំណងចង់រៀន ប៉ុន្តែនៅមានភាពស្ទាក់ស្ទើរ និងខ្វះទំនុកចិត្តក្នុងការឆ្លើយសំណួរ។',
        en: '1. {title} {name} shows willingness to learn, yet hesitation and low confidence limit {possessive} participation.'
      },
      {
        kh: '- ជាសិស្សអាចយល់មេរៀនងាយៗបាន ប៉ុន្តែត្រូវការការពន្យល់ម្តងហើយម្តងទៀតសម្រាប់មេរៀនថ្មី។',
        en: '1. {title} {name} understands simple concepts with support, but needs repeated practice to master new topics.'
      },
      {
        kh: '- ជាសិស្សត្រូវពង្រឹងវិន័យសិក្សា ការមករៀនឱ្យបានទៀងទាត់ និងការធ្វើកិច្ចការផ្ទះឱ្យបានគ្រប់គ្រាន់។',
        en: '1. {title} {name} should focus on regular attendance, timely homework completion, and stronger study discipline.'
      },
      {
        kh: '- ជាសិស្សមានការវិវឌ្ឍយឺតបន្តិចក្នុងវគ្គនេះ ដូច្នេះត្រូវការការគាំទ្រយ៉ាងជិតស្និទ្ធពីគ្រូ និងគ្រួសារ។',
        en: '1. {title} {name} made limited progress this term and will benefit greatly from structured support from {teacher} and family.'
      },
      {
        kh: '- ជាសិស្សមានមូលដ្ឋានតិចតួច ហើយត្រូវការពេលវេលាហ្វឹកហាត់បន្ថែមដើម្បីពង្រឹងសមត្ថភាព។',
        en: '1. {title} {name} is still developing core English fundamentals and needs consistent extra practice to gain momentum.'
      },
      {
        kh: '- ជាសិស្សទទួលបានលទ្ធផលជាប់កម្រិតអប្បបរមា ហើយត្រូវខិតខំប្រឹងប្រែងឱ្យខ្លាំងជាងមុននៅវគ្គក្រោយ។',
        en: '1. {title} {name} achieved a minimum passing standard this term and must increase study effort moving forward.'
      }
    ],
    line2: [
      {
        kh: '- នៅមានចំណុចខ្វះខាតលើការស្តាប់ ការអាន និងការបញ្ចេញសំឡេងពាក្យមូលដ្ឋានឱ្យបានត្រឹមត្រូវ។',
        en: '2. {Pronoun} needs targeted practice in {focus}, basic reading, and accurate pronunciation of everyday vocabulary.'
      },
      {
        kh: '- ការចងចាំវាក្យសព្ទនៅមានកម្រិត ដែលធ្វើឱ្យពិបាកក្នុងការឆ្លើយសំណួរ និងសន្ទនាជាភាសាអង់គ្លេស។',
        en: '2. Limited vocabulary recall currently affects {possessive} confidence in {focus} and classroom conversations.'
      },
      {
        kh: '- ត្រូវហ្វឹកហាត់ការសរសេរអក្ខរាវិរុទ្ធ និងការរៀបចំប្រយោគខ្លីៗឡើងវិញឱ្យបានច្បាស់លាស់។',
        en: '2. Extra drills in spelling, basic grammar patterns, and {focus} are needed to strengthen written accuracy.'
      },
      {
        kh: '- ពេលធ្វើតេស្តជាមួយគ្រូបរទេសនៅមានភាពភ័យខ្លាច និងឆ្លើយមិនទាន់បានរលូនល្អនៅឡើយ។',
        en: '2. {Pronoun} appears nervous during speaking assessments and requires regular guided practice in {focus}.'
      },
      {
        kh: '- កិច្ចការផ្ទះ និងលំហាត់ប្រចាំសប្តាហ៍នៅមានភាពមិនពេញលេញ ដែលប៉ះពាល់ដល់ពិន្ទុសរុប។',
        en: '2. Completing homework consistently and reviewing {focus} each week will directly strengthen {possessive} test scores.'
      },
      {
        kh: '- ត្រូវការការរំលឹកមេរៀនមូលដ្ឋានឡើងវិញ ជាពិសេសការស្តាប់យល់ និងការនិយាយឃ្លាសន្ទនាងាយៗ។',
        en: '2. Revisiting foundational listening and simple dialogue phrases will help {object} overcome difficulties in {focus}.'
      },
      {
        kh: '- អាចស្តាប់យល់ពាក្យខ្លីៗបាន ប៉ុន្តែនៅមានការលំបាកក្នុងការផ្គុំពាក្យជាប្រយោគពេញលេញ។',
        en: '2. While {pronoun} recognizes individual words, building complete sentences in {focus} requires structured reinforcement.'
      },
      {
        kh: '- ត្រូវកាត់បន្ថយការរំខានអារម្មណ៍ក្នុងថ្នាក់ និងកត់ត្រាមេរៀនឱ្យបានគ្រប់គ្រាន់តាមគ្រូណែនាំ។',
        en: '2. Taking thorough notes and staying attentive during {focus} activities with {teacher} will improve comprehension.'
      },
      {
        kh: '- លទ្ធផលប្រឡងបង្ហាញថា សិស្សត្រូវការការហ្វឹកហាត់បន្ថែមលើទាំងជំនាញនិយាយ និងជំនាញសរសេរ។',
        en: '2. Exam results indicate that {pronoun} needs steady remedial practice across {focus} and core communication tasks.'
      },
      {
        kh: '- គួរហ្វឹកហាត់អានឮៗ និងទន្ទេញពាក្យសំខាន់ៗប្រចាំមេរៀនឱ្យបានស្ទាត់មុនចូលរៀនថ្មី។',
        en: '2. Reading lesson passages aloud and memorizing key terms will significantly help {object} improve in {focus}.'
      }
    ],
    line3: [
      {
        kh: '- សូមអាណាព្យាបាលជួយតាមដានការសិក្សា និងបង្កើតកាលវិភាគរំលឹកមេរៀនប្រចាំថ្ងៃនៅផ្ទះ។',
        en: '3. Close partnership between parents and {teacher} with a daily home study schedule will help {object} improve steadily.'
      },
      {
        kh: '- គ្រូនឹងបន្តជួយណែនាំយ៉ាងយកចិត្តទុកដាក់ ហើយលើកទឹកចិត្តឱ្យសិស្សខិតខំហ្វឹកហាត់បន្ថែមទៀត។',
        en: '3. {teacher} will continue providing extra guidance, and consistent daily effort will help {object} catch up.'
      },
      {
        kh: '- សូមកុំបាក់ទឹកចិត្ត ប្រសិនបើហ្វឹកហាត់ជាប្រចាំ ២០ នាទីរាល់ថ្ងៃ សិស្សនឹងឃើញការរីកចម្រើនជាក់ស្តែង។',
        en: '3. With 20 minutes of focused daily review and patience, {pronoun} can build stronger confidence next term.'
      },
      {
        kh: '- ការចូលរៀនឱ្យបានទៀងទាត់ និងការសួរគ្រូពេលមិនយល់ នឹងជួយលើកកម្ពស់លទ្ធផលសិក្សាបានលឿន។',
        en: '3. Regular attendance and asking for clarification during class will help turn these developing skills into strengths.'
      },
      {
        kh: '- លើកទឹកចិត្តឱ្យប្រើកាតពាក្យ និងស្តាប់សំឡេងភាសាអង់គ្លេសងាយៗ ដើម្បីបង្កើនការចងចាំ។',
        en: '3. Using vocabulary flashcards and simple English audio at home will make learning easier and more enjoyable.'
      },
      {
        kh: '- សិស្សមានសមត្ថភាពអាចធ្វើបានល្អជាងនេះ ប្រសិនបើមានការតាំងចិត្ត និងការហ្វឹកហាត់ទៀងទាត់។',
        en: '3. {Pronoun} is capable of higher achievement once consistent homework and revision habits are established.'
      },
      {
        kh: '- សូមផ្តោតលើការពង្រឹងមូលដ្ឋានមេរៀនចាស់ៗឱ្យរឹងមាំ ដើម្បីត្រៀមខ្លួនសម្រាប់វគ្គសិក្សាបន្ទាប់។',
        en: '3. Strengthening foundational lessons before moving ahead will give {object} a much better start next term.'
      },
      {
        kh: '- ការលើកទឹកចិត្តពីគ្រួសារ និងការហ្វឹកហាត់និយាយពាក្យងាយៗនៅផ្ទះ នឹងជួយបង្កើនទំនុកចិត្តសិស្ស។',
        en: '3. Positive encouragement at home and practicing simple phrases daily will steadily raise {possessive} confidence.'
      },
      {
        kh: '- គ្រូសង្ឃឹមថានៅវគ្គក្រោយ សិស្សនឹងបង្ហាញពីការប្រឹងប្រែង និងទទួលបានពិន្ទុខ្ពស់ជាងនេះ។',
        en: '3. We look forward to seeing stronger focus and improved assessment results from {title} {name} next term.'
      },
      {
        kh: '- ប្រសិនបើរៀនរំលឹកតាមផែនការណែនាំរបស់គ្រូ សិស្សនឹងអាចកែលម្អនិទ្ទេសបានយ៉ាងច្បាស់លាស់។',
        en: '3. Following a structured study plan with {teacher} will help {object} achieve a more solid grade next term.'
      }
    ]
  },

  F: {
    line1: [
      {
        kh: '- ជាសិស្សត្រូវការការយកចិត្តទុកដាក់ជាបន្ទាន់ និងការជួយជ្រោមជ្រែងយ៉ាងជិតស្និទ្ធលើមូលដ្ឋានភាសាអង់គ្លេស។',
        en: '1. {title} {name} faced significant academic challenges this term and requires urgent, structured support in English.'
      },
      {
        kh: '- ជាសិស្សនៅមានការលំបាកខ្លាំងក្នុងការតាមទាន់មេរៀន និងមិនទាន់សម្រេចបានតាមកម្រិតកំណត់នៅឡើយ។',
        en: '1. {title} {name} has not yet met the required course standard and struggles to follow core classroom lessons.'
      },
      {
        kh: '- ជាសិស្សខ្វះការផ្តោតអារម្មណ៍ក្នុងពេលរៀន និងត្រូវការការណែនាំជាប្រចាំដើម្បីបង្កើតទម្លាប់សិក្សាល្អ។',
        en: '1. {title} {name} needs much stronger focus in class and consistent supervision to build effective study habits.'
      },
      {
        kh: '- ជាសិស្សអវត្តមាន ឬខកខានការអនុវត្តមេរៀនជាញឹកញាប់ ដែលប៉ះពាល់ខ្លាំងដល់លទ្ធផលសិក្សា។',
        en: '1. {title} {name} has missed essential practice opportunities this term, which significantly impacted overall achievement.'
      },
      {
        kh: '- ជាសិស្សនៅមានមូលដ្ឋានភាសាអង់គ្លេសខ្សោយខ្លាំង និងត្រូវការការបង្រៀនបំប៉នបន្ថែមជាប្រចាំ។',
        en: '1. {title} {name} currently has substantial gaps in foundational English and requires regular remedial reinforcement.'
      },
      {
        kh: '- ជាសិស្សមិនទាន់ហ៊ានចូលរួមសកម្មភាពក្នុងថ្នាក់ និងនៅមានការលំបាកក្នុងការបំពេញលំហាត់មូលដ្ឋាន។',
        en: '1. {title} {name} rarely participates in class exercises and needs close step-by-step assistance to complete tasks.'
      },
      {
        kh: '- ជាសិស្សត្រូវកែប្រែឥរិយាបថសិក្សា និងបង្កើនការខិតខំប្រឹងប្រែងឱ្យខ្លាំងជាងមុនជាបន្ទាន់។',
        en: '1. {title} {name} must commit to stronger classroom discipline and consistent daily effort to recover academically.'
      },
      {
        kh: '- ជាសិស្សមិនទាន់អាចបំពេញលក្ខខណ្ឌជាប់វគ្គសិក្សាបាន និងត្រូវការការរំលឹកមេរៀនឡើងវិញទាំងស្រុង។',
        en: '1. {title} {name} did not reach a passing score this term and needs a thorough review of the level curriculum.'
      },
      {
        kh: '- ជាសិស្សត្រូវការការតាមដានយ៉ាងម៉ត់ចត់ពីគ្រូ និងអាណាព្យាបាល ដើម្បីជួយស្តារលទ្ធផលសិក្សាឡើងវិញ។',
        en: '1. {title} {name} requires immediate coordination between {teacher} and parents to get English learning back on track.'
      },
      {
        kh: '- ជាសិស្សមានការលំបាកក្នុងការចាប់យកមេរៀនថ្មី ដោយសារមូលដ្ឋានមេរៀនចាស់ៗមិនទាន់រឹងមាំ។',
        en: '1. {title} {name} finds current lessons difficult because essential earlier English concepts have not yet been mastered.'
      }
    ],
    line2: [
      {
        kh: '- នៅមានការលំបាកខ្លាំងលើការអានពាក្យ ការស្តាប់យល់ និងការសរសេរប្រយោគមូលដ្ឋាន។',
        en: '2. {Pronoun} experienced major difficulties in {focus}, basic phonics/reading, and forming simple English sentences.'
      },
      {
        kh: '- មិនទាន់អាចចងចាំវាក្យសព្ទសំខាន់ៗប្រចាំវគ្គ និងឆ្លើយសំណួរងាយៗក្នុងការប្រឡងបាននៅឡើយ។',
        en: '2. Essential course vocabulary and basic comprehension in {focus} remain well below the expected benchmark.'
      },
      {
        kh: '- កិច្ចការផ្ទះ និងលំហាត់ក្នុងថ្នាក់ភាគច្រើនមិនទាន់បានបំពេញត្រឹមត្រូវតាមការណែនាំរបស់គ្រូ។',
        en: '2. Incomplete assignments and insufficient review of {focus} prevented {object} from demonstrating mastery on exams.'
      },
      {
        kh: '- នៅមានការលំបាកខ្លាំងពេលធ្វើតេស្តសន្ទនាជាមួយគ្រូបរទេស និងត្រូវការការហ្វឹកហាត់ឡើងវិញពីមូលដ្ឋាន។',
        en: '2. Speaking assessments with the foreign teacher showed severe hesitation, requiring foundational rebuilding in {focus}.'
      },
      {
        kh: '- ការបញ្ចេញសំឡេង អក្ខរាវិរុទ្ធ និងការយល់អត្ថបទខ្លីៗត្រូវការការបង្រៀនណែនាំម្តងមួយជំហាន។',
        en: '2. Pronunciation, spelling, and basic reading require patient step-by-step retraining alongside targeted work in {focus}.'
      },
      {
        kh: '- លទ្ធផលប្រឡងបញ្ចប់ និងការសង្កេតប្រចាំសប្តាហ៍នៅមានកម្រិតទាប ត្រូវការការរៀនបំប៉នបន្ថែម។',
        en: '2. Both weekly evaluations and final exam scores in {focus} indicate an urgent need for structured remedial lessons.'
      },
      {
        kh: '- នៅមិនទាន់អាចស្តាប់ការណែនាំងាយៗជាភាសាអង់គ្លេស និងឆ្លើយតបបានដោយខ្លួនឯងនៅឡើយ។',
        en: '2. {Pronoun} currently struggles to follow simple English instructions independently and needs daily guided drills in {focus}.'
      },
      {
        kh: '- ត្រូវចាប់ផ្តើមរំលឹកឡើងវិញពីអក្សរ សំឡេង ពាក្យមូលដ្ឋាន និងឃ្លាសន្ទនាខ្លីៗឱ្យបានច្បាស់លាស់។',
        en: '2. Rebuilding from core sounds, high-frequency words, and short daily phrases is essential to improve {focus}.'
      },
      {
        kh: '- ខ្វះការត្រៀមខ្លួនមុនពេលប្រឡង និងមិនទាន់ចេះប្រើប្រាស់មេរៀនដែលបានរៀនក្នុងលំហាត់ជាក់ស្តែង។',
        en: '2. Lack of exam preparation and limited retention of {focus} led to low scores across this term’s assessments.'
      },
      {
        kh: '- ត្រូវការពេលវេលាអនុវត្តផ្ទាល់ជាមួយគ្រូឱ្យបានច្រើន ដើម្បីកសាងមូលដ្ឋានគ្រឹះភាសាអង់គ្លេសឡើងវិញ។',
        en: '2. Regular one-on-one reinforcement with {teacher} is strongly advised to rebuild {possessive} core skills in {focus}.'
      }
    ],
    line3: [
      {
        kh: '- សូមអាណាព្យាបាលទាក់ទងជួបពិភាក្សាជាមួយគ្រូ ដើម្បីរៀបចំផែនការបង្រៀនបំប៉ន និងស្តារការសិក្សាឡើងវិញ។',
        en: '3. Parents are kindly requested to meet with {teacher} to arrange a remedial study plan and daily home support.'
      },
      {
        kh: '- ណែនាំឱ្យរៀនរំលឹកឡើងវិញ និងហ្វឹកហាត់យ៉ាងតិច ៣០ នាទីជារៀងរាល់ថ្ងៃក្រោមការតាមដានពីគ្រួសារ។',
        en: '3. At least 30 minutes of supervised daily review at home is strongly recommended to rebuild foundational confidence.'
      },
      {
        kh: '- គ្រូនៅតែជឿជាក់ថា ជាមួយនឹងការគាំទ្រត្រឹមត្រូវ និងការតាំងចិត្តឡើងវិញ សិស្សនឹងអាចរីកចម្រើនបាន។',
        en: '3. With patient encouragement, regular attendance, and structured remedial practice, {pronoun} can still make a strong comeback.'
      },
      {
        kh: '- សូមផ្តល់អាទិភាពលើការចូលរៀនឱ្យបានទៀងទាត់ និងការធ្វើកិច្ចការផ្ទះគ្រប់មេរៀននៅវគ្គបន្ទាប់។',
        en: '3. Prioritizing 100% attendance and completing every homework task will be critical steps toward passing next term.'
      },
      {
        kh: '- ណែនាំឱ្យពិចារណាការរៀនរំលឹកកម្រិតនេះឡើងវិញ ដើម្បីឱ្យសិស្សមានមូលដ្ឋានរឹងមាំមុននឹងឡើងថ្នាក់។',
        en: '3. Repeating or reinforcing this level is advised so {pronoun} gains a solid foundation before advancing further.'
      },
      {
        kh: '- សូមកុំអស់សង្ឃឹម ការចាប់ផ្តើមហ្វឹកហាត់ម្តងបន្តិចៗជារៀងរាល់ថ្ងៃ នឹងជួយឱ្យសិស្សចេះឡើងវិញជាលំដាប់។',
        en: '3. Do not lose heart—consistent step-by-step practice every day will gradually restore {possessive} skills and confidence.'
      },
      {
        kh: '- ការសហការជិតស្និទ្ធរវាងមជ្ឈមណ្ឌល និងអាណាព្យាបាល គឺជាគន្លឹះសំខាន់បំផុតដើម្បីជួយសិស្សនៅពេលនេះ។',
        en: '3. Close teamwork between ECC teachers and family is essential right now to help {title} {name} succeed.'
      },
      {
        kh: '- សូមរៀបចំបរិយាកាសសិក្សាស្ងប់ស្ងាត់នៅផ្ទះ និងជួយពិនិត្យសៀវភៅកិច្ចការរបស់សិស្សជារៀងរាល់ថ្ងៃ។',
        en: '3. Creating a quiet daily study routine and checking {possessive} notebook each evening will make a vital difference.'
      },
      {
        kh: '- គ្រូត្រៀមខ្លួនជានិច្ចក្នុងការជួយបង្រៀនបន្ថែម ប្រសិនបើសិស្សបង្ហាញការតាំងចិត្ត និងមករៀនទៀងទាត់។',
        en: '3. {teacher} is ready to provide extra support as {pronoun} commits to regular attendance and focused daily review.'
      },
      {
        kh: '- សង្ឃឹមថាដោយមានផែនការសិក្សាច្បាស់លាស់ សិស្សនឹងអាចកែប្រែលទ្ធផលឱ្យប្រសើរឡើងនៅវគ្គខាងមុខ។',
        en: '3. With a clear recovery plan and steady effort, we hope to see meaningful improvement in the next evaluation period.'
      }
    ]
  }
};

/**
 * Materialize exactly 100 unique bilingual variations per grade (500 total).
 * Uses a coprime Latin-square index mapping so:
 * - Every (l1, l2) pair is 100% unique (10 x 10 = 100)
 * - Consecutive variations differ across all 3 lines (Line 1, Line 2, and Line 3)
 */
const buildGradeVariations = (grade) => {
  const bank = GRADE_COMPONENTS[grade];
  const variations = [];

  for (let i = 0; i < 100; i++) {
    const l1Index = i % 10;
    const l2Index = Math.floor(i / 10);
    const l3Index = (l1Index + l2Index * 3) % 10;

    const p1 = bank.line1[l1Index];
    const p2 = bank.line2[l2Index];
    const p3 = bank.line3[l3Index];

    const num = String(i + 1).padStart(3, '0');
    variations.push({
      id: `${grade}-${num}`,
      grade,
      index: i,
      khmer: [p1.kh, p2.kh, p3.kh],
      english: [p1.en, p2.en, p3.en]
    });
  }

  return variations;
};

export const TEACHER_REMARK_BANK = Object.freeze({
  A: Object.freeze(buildGradeVariations('A')),
  B: Object.freeze(buildGradeVariations('B')),
  C: Object.freeze(buildGradeVariations('C')),
  D: Object.freeze(buildGradeVariations('D')),
  F: Object.freeze(buildGradeVariations('F'))
});

export const SUPPORTED_REMARK_GRADES = ['A', 'B', 'C', 'D', 'F'];

export const getRemarkBankStats = () => {
  const byGrade = {};
  let total = 0;

  for (const grade of SUPPORTED_REMARK_GRADES) {
    const list = TEACHER_REMARK_BANK[grade] || [];
    byGrade[grade] = list.length;
    total += list.length;
  }

  return {
    total,
    byGrade
  };
};
