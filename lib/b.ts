import type {Uni} from './types'

export const b: Uni[] = [
  {
    id: 'SIT',
    name: 'Singapore Institute of Technology',
    open: '2027-01-06',
    close: '2027-03-19',
    windowSource: 0,
    sources: [
      {
        title: 'SIT Undergraduate Admissions',
        url: 'https://www.singaporetech.edu.sg/admissions/undergraduate',
        checked: '2026-12-23',
        evidence:
          'Online application period 6 January - 19 March 2027; fee and supporting documents due within 1 week after deadline; 6th semester poly results within 7 working days of receipt; interviews mid-Feb to mid-May 2027; outcomes mid-Apr to mid-May 2027; acceptance 24 May 2027; appeal 25 May - 2 June 2027.',
      },
      {
        title: 'SIT Admissions FAQs',
        url: 'https://www.singaporetech.edu.sg/admissions/admissions-faqs',
        checked: '2026-12-23',
        evidence:
          'Application fee S$16.35 including GST, non-refundable, paid online, deadline 1 week after application window closes; final-semester poly applicants may apply with first 5 semesters but must submit final results; supporting documents uploaded online.',
      },
      {
        title: 'SIT Returning NSmen',
        url: 'https://www.singaporetech.edu.sg/admissions/undergraduate/returning-nsmen',
        checked: '2026-12-23',
        evidence:
          'SC/PR males required to serve NS may apply in the application period; successful applicants have a place reserved until full-time NS is completed. From AY2025 no separate confirmation exercise; reserved offer confirmed by default. SIT term starts early September; NSF with ORD after term start may apply for NS disruption, otherwise matriculation year can be amended.',
      },
      {
        title: 'SIT Matriculation (AY2026/27, historical reference)',
        url: 'https://www.singaporetech.edu.sg/admissions/undergraduate/matriculation',
        checked: '2026-12-23',
        evidence:
          'Page currently states matriculation information for AY2026/2027: non-EAE matriculation packages from mid-May 2026; one-time non-refundable matriculation fee S$54.50 with GST; deadline 30 June 2026 for most learners. AY2027/28 dates not yet published on this page.',
      },
      {
        title: 'SIT Scholarships',
        url: 'https://www.singaporetech.edu.sg/admissions/scholarships',
        checked: '2026-12-23',
        evidence:
          'Scholarships awarded mainly on merit for one academic year up to full degree duration; undergraduate scholarship application is made with the admission application.',
      },
    ],
    facts: [
      {
        label: 'AY2027/28 poly application window',
        text: 'Online application for the 2027 intake is 6 January 2027 to 19 March 2027.',
        source: 0,
      },
      {
        label: 'Application fee',
        text: 'S$16.35 including GST, non-refundable, payable online; payment deadline is 1 week after the application window closes.',
        source: 1,
      },
      {
        label: 'Document deadline',
        text: 'Application fee payment and online submission of supporting documents must be completed within 1 week after the admission deadline; final-semester polytechnic results are due within 7 working days of receiving them.',
        source: 0,
      },
      {
        label: 'Final-semester poly applicants',
        text: 'May apply with first 5 semesters of polytechnic results; submission of final-semester results is mandatory upon receipt.',
        source: 1,
      },
      {
        label: 'Interviews',
        text: 'Admission interviews run mid-February to mid-May 2027 by programme; Health Sciences Admission Exercise 23 March - 24 April 2027.',
        source: 0,
      },
      {
        label: 'Outcome, acceptance and appeal',
        text: 'Offers released mid-April to mid-May 2027; acceptance of offer 24 May 2027; appeal period 25 May - 2 June 2027 with appeal offers from early June 2027.',
        source: 0,
      },
      {
        label: 'NS deferment and reserved place',
        text: 'SC/PR males with full-time NS liability may apply within the window; successful applicants have their place reserved until full-time NS is completed. From AY2025 there is no separate returning-NSman confirmation exercise: the reserved offer is confirmed by default.',
        source: 2,
      },
      {
        label: 'NS disruption / ORD after term start',
        text: 'SIT terms start in early September. NSF whose ORD falls after term commencement may seek NS disruption to start with the cohort; if disruption is not approved, SIT reviews and amends the matriculation year.',
        source: 2,
      },
      {
        label: 'Matriculation date AY2027/28',
        text: 'Not yet published on the checked matriculation page; the page still shows AY2026/27 dates.',
        source: 3,
      },
      {
        label: 'Matriculation (historical AY2026/27)',
        text: 'Non-EAE matriculation packages from mid-May 2026; one-time non-refundable matriculation fee S$54.50 including GST; deadline 30 June 2026 for most learners. Historical reference only.',
        source: 3,
      },
      {
        label: 'Scholarships',
        text: 'Undergraduate scholarships are considered as part of the admission application; awarded mainly on merit for one academic year up to full degree duration.',
        source: 4,
      },
    ],
    docs: [
      {task: 'Submit online application and pay S$16.35 application fee', source: 0},
      {task: 'Upload polytechnic transcripts for semesters completed; if using first 5 semesters, upload final results within 7 working days of receipt', source: 1},
      {task: 'Upload all supporting documents online within 1 week after the application deadline', source: 0},
      {task: 'Prepare for interview/screening and any required portfolio, essay or test for the chosen programme', source: 0},
      {task: 'Indicate scholarship interest in the admission application', source: 0},
      {task: 'If serving NS: apply within the window and accept the offer by the deadline to reserve the place until NS completion', source: 2},
    ],
  },
  {
    id: 'SUTD',
    name: 'Singapore University of Technology and Design',
    open: '2027-01-04',
    close: '2027-03-05',
    windowSource: 0,
    report: '2027-09-08',
    reportSource: 3,
    sources: [
      {
        title: 'SUTD Local Diploma Application Timeline',
        url: 'https://www.sutd.edu.sg/admissions/undergraduate/local-diploma/application-timeline/',
        checked: '2026-12-23',
        evidence:
          'For local Diploma applicants, application period is 4 January 2027 to 5 March 2027. Shortlisted applicants notified latest by end April for a conversation; outcome email by mid-May; acceptance by deadline stated in offer letter. Final-semester poly applicants may apply with first 5 semesters and upload final transcript within 3 days of receipt.',
      },
      {
        title: 'SUTD Undergraduate Admissions FAQs (page 3)',
        url: 'https://www.sutd.edu.sg/admissions/undergraduate/faq/?paged=3',
        checked: '2026-12-23',
        evidence:
          'A non-refundable application fee of S$20 (inclusive of GST) is payable; payment must be made by the application closing date by debit or credit card only.',
      },
      {
        title: 'SUTD Application Guide',
        url: 'https://www.sutd.edu.sg/admissions/undergraduate/application-guide/',
        checked: '2026-12-23',
        evidence:
          'Application requires NRIC/passport copy, academic transcripts and certificates, personal insight question responses, up to two referees with testimonial/recommendation upload, and supporting documents for achievements; indicate scholarship and/or financial aid interest in the same application.',
      },
      {
        title: 'SUTD Academic Calendar',
        url: 'https://www.sutd.edu.sg/education/undergraduate/academic-calendar/',
        checked: '2026-12-23',
        evidence:
          'One undergraduate intake each September. For 2027, Matriculation for Freshmores is 8 September 2027, orientation 9-11 September 2027, and Week 1 starts 13 September 2027. Calendar states information correct as of 17 December 2026.',
      },
      {
        title: 'SUTD Scholarships administered by SUTD',
        url: 'https://www.sutd.edu.sg/admissions/undergraduate/scholarship/sutd-administered',
        checked: '2026-12-23',
        evidence:
          'Applicants indicate interest in SUTD scholarships within the admission application; admission and scholarship are evaluated together and outcome notified with the admission offer.',
      },
      {
        title: 'SUTD Undergraduate Admissions FAQs (page 4)',
        url: 'https://www.sutd.edu.sg/admissions/undergraduate/faq/?paged=4',
        checked: '2026-12-23',
        evidence:
          'FAQ refers to students who have a place reserved for future intakes applying for financial aid in their matriculation year.',
      },
      {title:'SUTD undergraduate SHARP FAQ · NS applicants',url:'https://www.sutd.edu.sg/education/undergraduate/special-programmes/sharp/faq/?paged=2',checked:'2026-12-23',evidence:'SUTD describes reservation for the immediate intake after ORD for serving applicants accepting offers. Check applicability with your programme.'},
    ],
    facts: [
      {
        label: 'AY2027/28 local diploma application window',
        text: '4 January 2027 to 5 March 2027.',
        source: 0,
      },
      {
        label: 'Application fee',
        text: 'S$20 including GST, non-refundable; payable by debit or credit card by the application closing date.',
        source: 1,
      },
      {
        label: 'Selection and outcomes',
        text: 'Selected applicants attend a conversation with SUTD faculty/leader, notified latest by end April; outcome notified by email by mid-May 2027.',
        source: 0,
      },
      {
        label: 'Acceptance',
        text: 'Accept offer by the deadline stated in the offer letter.',
        source: 0,
      },
      {
        label: 'Final-semester poly applicants',
        text: 'May apply with results from first 5 semesters; final transcript must be uploaded within 3 days of receipt. No advantage for applying with full diploma results versus 5 semesters.',
        source: 0,
      },
      {
        label: 'Matriculation and term start',
        text: 'SUTD has one September undergraduate intake. For 2027: Freshmores matriculation 8 September 2027, orientation 9-11 September 2027, Week 1 starts 13 September 2027.',
        source: 3,
      },
      {
        label: 'Documents',
        text: 'Upload NRIC/passport copy, academic transcripts and certificates, personal insight question responses, up to two referee details with testimonial/recommendation, and achievement supporting documents.',
        source: 2,
      },
      {
        label: 'NS policy',
        text: 'SUTD’s SHARP FAQ describes reservation after accepting an offer for the immediate intake following ORD. Confirm the rule for your programme before relying on it.',
        source: 6,
      },
      {
        label: 'Scholarships',
        text: 'Indicate SUTD scholarship interest in the admission application; admission and scholarship are assessed together.',
        source: 4,
      },
    ],
    docs: [
      {task: 'Prepare NRIC/passport copy and academic transcripts and certificates', source: 2},
      {task: 'Respond to SUTD personal insight questions', source: 2},
      {task: 'List up to two referees and upload testimonial/recommendation letter(s)', source: 2},
      {task: 'Upload supporting documents for relevant achievements listed', source: 2},
      {task: 'Pay S$20 non-refundable application fee by closing date', source: 1},
      {task: 'If applying with 5 semesters: upload final polytechnic transcript within 3 days of receipt', source: 0},
      {task: 'Indicate scholarship and/or financial aid interest in the admission application', source: 2},
      {task: 'Prepare for a conversation with SUTD faculty/leader if shortlisted (notified by end April)', source: 0},
    ],
  },
  {
    id: 'SUSS',
    name: 'Singapore University of Social Sciences',
    open: '2026-11-19',
    close: '2027-03-19',
    windowSource: 0,
    sources: [
      {
        title: 'SUSS Full-time Undergraduate Application Guide',
        url: 'https://www.suss.edu.sg/admissions/application-process/how-to-apply/full-time-undergraduate-application-guide',
        checked: '2026-12-23',
        evidence:
          'One intake a year. E-application 19 Nov 2026 - 19 Mar 2027; interviews 18 Jan - 8 Jun 2027; outcomes Feb - Jul 2027; appeal 1 Apr - 28 May 2027; acceptance windows 4 Jan - 24 May 2027 and 1 Jun - 16 Jun 2027; matriculation 14 Jun - 23 Jul 2027; orientation 31 Jul 2027; Semester 1 commences 10 Aug 2027. Fee S$15 SC/PR and S$30 international inclusive of GST, non-refundable. Up to four ranked programme choices; supporting documents required; additional documents upload from 1 April (max two, one-time).',
      },
      {
        title: 'SUSS Scholarships and Sponsorships (Full-time Undergraduate)',
        url: 'https://www.suss.edu.sg/admissions/financial-matters/scholarships-sponsorships/full-time-undergraduate',
        checked: '2026-12-23',
        evidence:
          'Multiple listed SUSS/donor scholarships state an application period of 1 February to 15 March and outcomes by end May; selected scholarships may be applied concurrently with the full-time programme application.',
      },
      {
        title: 'SUSS Financial Aid (Full-time Undergraduate)',
        url: 'https://www.suss.edu.sg/admissions/financial-matters/financial-aid/full-time-undergraduate',
        checked: '2026-12-23',
        evidence:
          'Financial aid schemes for full-time undergraduates are applied for after acceptance; page lists grants, loans, bursaries and awards with scheme-specific application periods and documents.',
      },
      { title: 'SUSS full-time admission criteria', url: 'https://www.suss.edu.sg/admissions/application-process/eligibility/full-time-undergraduate-admission-criteria', checked: '2026-12-23', evidence: 'Successful male applicants awaiting enlistment or serving NS may reserve a place for up to two years.' },
    ],
    facts: [
      {
        label: 'AY2027/28 full-time application window',
        text: '19 November 2026 to 19 March 2027; there is one full-time admission intake a year.',
        source: 0,
      },
      {
        label: 'Application fee',
        text: 'S$15 for Singapore Citizens/PRs and S$30 for international students, inclusive of GST, non-refundable, per application.',
        source: 0,
      },
      {
        label: 'Programme choices',
        text: 'Applicants may select up to four ranked programme choices; choices and ranking are final after submission.',
        source: 0,
      },
      {
        label: 'Selection interviews',
        text: 'Admissions selection interviews run 18 January to 8 June 2027.',
        source: 0,
      },
      {
        label: 'Outcomes',
        text: 'Application outcomes notified by email between February and July 2027.',
        source: 0,
      },
      {
        label: 'Appeal period',
        text: '1 April to 28 May 2027.',
        source: 0,
      },
      {
        label: 'Acceptance windows',
        text: '1st window 4 January - 24 May 2027 for offers made before 24 May; 2nd window 1 June - 16 June 2027 for offers made 1-16 June.',
        source: 0,
      },
      {
        label: 'Matriculation and semester start',
        text: 'Matriculation 14 June - 23 July 2027; orientation 31 July 2027; Semester 1 commences 10 August 2027.',
        source: 0,
      },
      {
        label: 'Late documents',
        text: 'Additional documents may be uploaded from 1 April onwards; one-time submission of up to two additional documents only.',
        source: 0,
      },
      {
        label: 'Scholarships',
        text: 'Listed scholarships show a 1 February - 15 March application period with outcomes by end May; selected scholarships may be applied concurrently with the programme application.',
        source: 1,
      },
      {
        label: 'Financial aid',
        text: 'Financial aid may be applied for after acceptance; schemes have their own application periods and document requirements.',
        source: 2,
      },
      {
        label: 'NS policy',
        text: 'Successful male applicants awaiting enlistment or serving NS may be able to reserve a place for up to two years. Ask SUSS to confirm your return date.',
        source: 3,
      },
    ],
    docs: [
      {task: 'Submit online full-time application and pay S$15 (SC/PR) or S$30 (international) fee', source: 0},
      {task: 'Prepare and submit supporting documents according to the SUSS Document Checklist', source: 0},
      {task: 'Rank up to four programme choices (final after submission)', source: 0},
      {task: 'Prepare for selection: response essay, online cognitive test and programme-specific interview/assessment centre if shortlisted', source: 0},
      {task: 'If needed, upload up to two additional documents from 1 April (one-time submission)', source: 0},
      {task: 'Apply for selected scholarships within the 1 February - 15 March window where applicable', source: 1},
      {task: 'After accepting an offer, apply for financial aid schemes within their stated periods', source: 2},
    ],
  },
]
