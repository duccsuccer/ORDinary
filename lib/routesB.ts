import type { Uni } from './types'
import { source, fact, doc } from './evidence'

const checked = '2026-12-23'

const sussFulltimeUndergraduateApplicationGuide = source(checked, 'SUSS Full-time Undergraduate Application Guide', 'https://www.suss.edu.sg/admissions/application-process/how-to-apply/full-time-undergraduate-application-guide',
  'AY2027 full-time e-application 19 November 2026-19 March 2027; one intake a year; interviews 18 January-8 June 2027; outcomes February-July 2027; appeal 1 April-28 May 2027; acceptance windows 4 January-24 May and 1 June-16 June 2027; matriculation 14 June-23 July 2027; orientation 31 July; Semester 1 starts 10 August 2027.')

export const routesB: Record<'A-Level' | 'IB', Uni[]> = {
  'A-Level': [
    {
      id: 'SIT', name: 'Singapore Institute of Technology',
      open: '2027-01-06', close: '2027-03-19', windowSource: 0,
      sources: [
        source(checked, 'SIT Undergraduate Admissions', 'https://www.singaporetech.edu.sg/admissions/undergraduate',
          'AY2027 intake application period 6 January-19 March 2027; fee and supporting documents within 1 week after admission deadline; interviews mid-February to mid-May (Health Sciences 23 March-24 April); outcomes mid-April to mid-May; acceptance 24 May; appeal 25 May-2 June; matriculation June 2027; FYE end-August 2027.'),
        source(checked, 'SIT A-Levels Requirements', 'https://www.singaporetech.edu.sg/admissions/undergraduate/requirements/a-levels',
          'For Singapore-Cambridge GCE A-Level from 2025 examinations onward, passes in at least two H2 subjects and General Paper in the same sitting, plus MTL requirement; from AY2026 Project Work pass required and UAS uses three H2 subjects and GP.'),
      ],
      facts: [
        fact(0, 'AY2027/28 A-Level application window', 'Online application 2027-01-06 to 2027-03-19; fee and supporting documents due within 1 week after the admission deadline.'),
        fact(1, 'A-Level academic requirement', 'For 2025 and later Singapore-Cambridge GCE A-Level examinations: passes in at least two A/H2 subjects and General Paper offered in the same sitting; MTL requirement also applies. From AY2026 a Project Work pass is required.'),
        fact(1, 'UAS and subject choice', 'From AY2026 UAS uses three H2 content-based subjects and General Paper; H1 MTL and/or a fourth H1/H2 subject may count if they improve the score. H2 KI is no longer accepted in lieu of GP.'),
        fact(0, 'Selection and acceptance dates', 'Interviews mid-February to mid-May 2027 (Health Sciences Admission Exercise 2027-03-23 to 2027-04-24); offers mid-April to mid-May; acceptance 2027-05-24; appeal 2027-05-25 to 2027-06-02.'),
        fact(0, 'Matriculation and FYE', 'Matriculation in June 2027; First-Year Experience induction programmes at end-August 2027.'),
      ],
      docs: [
        doc(0, 'Submit online application by 2027-03-19 and rank up to 5 programme choices in preference order'),
        doc(0, 'Prepare a personal statement covering passion, aptitude, relevant experience, awards and memberships'),
        doc(0, 'Pay application fee and upload supporting documents online within 1 week after 2027-03-19'),
        doc(0, 'Prepare for programme interview/screening and any required portfolio, essay or written/technical test'),
        doc(1, 'Have Singapore-Cambridge A-Level results showing at least two H2 passes and GP in the same sitting; check MTL and Project Work requirements'),
      ],
    },
    {
      id: 'SUTD', name: 'Singapore University of Technology and Design',
      resultsRelease: true, close: '2027-03-19', windowSource: 0,
      sources: [
        source(checked, 'SUTD Singapore-Cambridge GCE A-Level Application Timeline', 'https://www.sutd.edu.sg/admissions/undergraduate/singapore-cambridge-gce-a-level/application-timeline',
          'AY2027 application period runs from the day of the 2026 GCE A-Level results release, tentatively 19-23 February 2027, to 19 March 2027; shortlisted applicants notified latest by end April; outcome email by mid-May; accept by deadline in offer letter.'),
        source(checked, 'SUTD Singapore-Cambridge GCE A-Level Criteria for Admission', 'https://www.sutd.edu.sg/admissions/undergraduate/singapore-cambridge-gce-a-level/criteria-for-admission/',
          'Requires good passes in three H2 content-based subjects, General Paper and a pass in Project Work; H2 Mathematics and an H2 Science subject recommended. From AY2026 UAS uses three H2 subjects and GP, PW must be passed, and H2 KI is no longer accepted in lieu of GP. MTL requirement applies.'),
      ],
      facts: [
        fact(0, 'AY2027/28 A-Level application window', 'Opens on the day of the 2026 GCE A-Level results release, tentatively 2027-02-19 to 2027-02-23, and closes 2027-03-19. The release day is conditional and has no confirmed exact date yet.'),
        fact(1, 'A-Level requirements', 'Good passes in three H2 content-based subjects, General Paper, and a pass in Project Work. H2 Mathematics and an H2 Science subject are recommended; H1/O-Level Mathematics and Science may also be considered.'),
        fact(1, 'UAS from AY2026', 'UAS uses three H2 content-based subjects and General Paper; H1 MTL and/or a fourth H1/H2 subject may be considered if it improves the score. H2 KI is treated as an H2 content-based subject, not a GP substitute.'),
        fact(0, 'Selection and outcome dates', 'Selected applicants attend an in-person or online conversation, notified latest by end April 2027; outcome email by mid-May 2027; acceptance deadline is stated in the offer letter.'),
        fact(1, 'MTL requirement', 'Singapore Citizens and PRs must meet the MTL requirement; those who have not may still apply and, if accepted, must fulfil it during study. MTL exemption is facilitated through the university application.'),
      ],
      docs: [
        doc(0, 'Submit one online application within the 2026 A-Level results release day to 2027-03-19 window; duplicate applications are not processed'),
        doc(1, 'Check three H2 passes, General Paper and Project Work pass meet the A-Level admission requirements'),
        doc(1, 'Check MTL requirement or submit an MTL exemption request through the application if applicable'),
        doc(0, 'Respond to a conversation with SUTD faculty/leader if selected, notified latest by end April 2027'),
        doc(0, 'Check outcome email by mid-May 2027 and accept by the deadline stated in the offer letter'),
      ],
    },
    {
      id: 'SUSS', name: 'Singapore University of Social Sciences',
      open: '2026-11-19', close: '2027-03-19', windowSource: 0,
      sources: [
        sussFulltimeUndergraduateApplicationGuide,
        source(checked, 'SUSS Full-time Undergraduate Admission Criteria', 'https://www.suss.edu.sg/admissions/application-process/eligibility/full-time-undergraduate-admission-criteria',
          'Singapore-Cambridge GCE A-Level taken in 2025 or after requires passes in at least two H2 content-based subjects and GP in the same sitting, a Project Work pass, and MTL requirement. For 2024 or earlier, GP or KI in the same sitting plus PW and an H1 contrasting subject.'),
      ],
      facts: [
        fact(0, 'AY2027/28 A-Level application window', 'Full-time e-application 2026-11-19 to 2027-03-19; SUSS has one full-time admission intake a year, with matriculation 2027-06-14 to 2027-07-23 and Semester 1 starting 2027-08-10.'),
        fact(1, 'A-Level requirements from 2025 examinations', 'Passes in at least two H2 content-based subjects and General Paper in the same sitting, a pass in Project Work, and fulfilment of the MTL requirement. H2 KI is no longer accepted in lieu of GP from AY2026.'),
        fact(1, 'A-Level requirements for 2024 or earlier', 'Passes in at least two H2 content-based subjects and GP or KI in the same sitting, a pass in Project Work and an H1 contrasting subject, plus the MTL requirement.'),
        fact(0, 'Selection and outcomes', 'Shortlisted applicants may undergo up to three stages: response essay, online cognitive test, and programme-specific interview or assessment centre. Interviews 2027-01-18 to 2027-06-08; outcomes by email February-July 2027.'),
        fact(0, 'Acceptance and additional documents', 'Acceptance window 1: 2027-01-04 to 2027-05-24 for offers made before 24 May; window 2: 2027-06-01 to 2027-06-16 for offers made 1-16 June. Up to two additional documents may be uploaded from 2027-04-01 in a one-time submission.'),
      ],
      docs: [
        doc(0, 'Submit one online full-time e-application by 2027-03-19 and pay the non-refundable application fee'),
        doc(0, 'Choose up to four ranked programme choices; choices and ranking are final after submission'),
        doc(0, 'Submit copies of all required supporting documents with the application'),
        doc(1, 'Check A-Level eligibility for the sitting year: 2025 or after needs 2 H2 + GP same sitting + PW + MTL; 2024 or earlier needs GP/KI same sitting + PW + H1 contrasting subject + MTL'),
        doc(0, 'Prepare for response essay, online cognitive test and programme-specific interview/assessment if shortlisted'),
        doc(0, 'Upload up to two additional documents from 2027-04-01 if needed; only one submission is allowed'),
      ],
    },
  ],
  'IB': [
    {
      id: 'SIT', name: 'Singapore Institute of Technology',
      open: '2027-01-06', close: '2027-03-19', windowSource: 0,
      sources: [
        source(checked, 'SIT Undergraduate Admissions', 'https://www.singaporetech.edu.sg/admissions/undergraduate',
          'AY2027 intake online application 6 January-19 March 2027; fee and supporting documents within 1 week after admission deadline; interviews mid-February to mid-May (Health Sciences 23 March-24 April); outcomes mid-April to mid-May; acceptance 24 May; appeal 25 May-2 June; matriculation June 2027; FYE end-August 2027.'),
        source(checked, 'SIT International Baccalaureate Requirements', 'https://www.singaporetech.edu.sg/admissions/undergraduate/requirements/international-baccalaureate',
          'Requires IB Diploma with grade 5 in at least two HL and one SL subjects. May 2027 IB candidates may apply with forecasted results before the 19 March 2027 closing date and provide actual results upon release in July during Appeals; earlier IB candidates must apply with actual results by 19 March 2027 and authorise IB to release transcripts to SIT.'),
      ],
      facts: [
        fact(0, 'AY2027/28 IB application window', 'Online application 2027-01-06 to 2027-03-19; fee and supporting documents due within 1 week after the admission deadline.'),
        fact(1, 'IB academic requirement', 'Obtain the IB Diploma with a grade 5 in at least two Higher Level and one Standard Level subjects; MTL requirement and programme-specific requirements also apply.'),
        fact(1, 'May 2027 IB session exception', 'Students sitting the May 2027 IB exams may submit forecasted results before the 2027-03-19 closing date and provide actual IB results upon release in July during Appeals. Students who sat earlier IB exams must apply with actual IB Diploma results by 2027-03-19.'),
        fact(1, 'Transcript authorisation', 'After applying, IB candidates must authorise the IB to release their transcripts to SIT upon receiving actual results; this can be done through the school IB coordinator.'),
        fact(0, 'Key selection and outcome dates', 'Interviews mid-February to mid-May 2027 (Health Sciences Admission Exercise 2027-03-23 to 2027-04-24); offers mid-April to mid-May; acceptance 2027-05-24; appeal 2027-05-25 to 2027-06-02.'),
      ],
      docs: [
        doc(0, 'Submit online application by 2027-03-19 and rank up to 5 programme choices in preference order'),
        doc(0, 'Prepare a personal statement covering passion, aptitude, relevant experience, awards and memberships'),
        doc(1, 'May 2027 IB candidates: submit forecasted results by 2027-03-19 and provide actual results upon release in July during Appeals'),
        doc(1, 'Earlier IB candidates: submit actual IB Diploma results by 2027-03-19 and authorise IB to release transcripts to SIT'),
        doc(0, 'Pay application fee and upload supporting documents online within 1 week after 2027-03-19'),
        doc(0, 'Prepare for programme interview/screening and any required portfolio, essay or written/technical test'),
      ],
    },
    {
      id: 'SUTD', name: 'Singapore University of Technology and Design',
      open: '2027-01-04', close: '2027-03-05', windowSource: 0,
      sources: [
        source(checked, 'SUTD International Baccalaureate Diploma (Singapore) Application Timeline', 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-singapore/application-timeline',
          'For IB Diploma applicants from ACS (Independent), St Joseph’s Institution, SOTA and Singapore Sports School, AY2027 application period is 4 January-5 March 2027; shortlisted applicants notified latest by end April; outcome email by mid-May; accept by deadline in offer letter.'),
        source(checked, 'SUTD International Baccalaureate Diploma (Singapore) Criteria for Admission', 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-singapore/criteria-for-admission/',
          'Requires good passes in at least three HL and one SL subjects plus TOK; HL Mathematics and a Science subject recommended; applicants must authorise IBO to release IB transcripts to SUTD. MTL requirement applies, and applicants not from the four named Singapore schools use the International IB route.'),
        source(checked, 'SUTD International Baccalaureate Diploma (International) Criteria for Admission', 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-international/criteria-for-admission/',
          'For international schools in Singapore or outside Singapore: May-session applicants may apply with school-attested predicted results; shortlisted applicants may be invited to SUTD University Entrance Examination for early consideration. Those applying with predicted results must submit actual IB results within 3 days following the official release date in July.'),
        source(checked, 'SUTD International IB timeline', 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-international/application-timeline/',
          'January 4 to March 5, 2027, for the international IB route.'),
      ],
      facts: [
        fact(3, 'International IB application window', 'International IB applicants also apply from 4 January to 5 March 2027. Check requirements for your school and session.'),
        fact(0, 'AY2027/28 Singapore IB application window', 'For IB Diploma students from ACS (Independent), St Joseph’s Institution, SOTA and Singapore Sports School: 2027-01-04 to 2027-03-05.'),
        fact(1, 'Singapore IB academic requirement', 'Good passes in at least three Higher Level and one Standard Level subjects plus Theory of Knowledge. Higher Level Mathematics and a Science subject are recommended but not compulsory; MTL requirement applies.'),
        fact(1, 'IB transcript authorisation', 'Applicants must authorise the International Baccalaureate Organisation to release their IB transcripts to SUTD through their school Diploma Programme coordinator.'),
        fact(2, 'May-session exception on SUTD International IB route', 'On the separate International IB page for international schools in Singapore or outside Singapore, May-session applicants may use predicted results; shortlisted applicants may sit the SUTD University Entrance Examination for early consideration, and actual IB results are due within 3 days after the official July release. The Singapore-school IB page did not state a separate May-session deadline.'),
        fact(0, 'Selection and outcome dates', 'Selected applicants attend an in-person or online conversation, notified latest by end April 2027; outcome email by mid-May 2027; acceptance deadline is in the offer letter.'),
      ],
      docs: [
        doc(0, 'Submit one online application during 2027-01-04 to 2027-03-05; duplicate applications are not processed'),
        doc(1, 'Check three HL and one SL passes plus TOK meet the Singapore IB admission requirements'),
        doc(1, 'Authorise IBO to release IB transcripts to SUTD through the school IB coordinator'),
        doc(0, 'Respond to a conversation with SUTD faculty/leader if selected, notified latest by end April 2027'),
        doc(0, 'Check outcome email by mid-May 2027 and accept by the deadline stated in the offer letter'),
        doc(2, 'If applying through the International IB route with May predicted results: prepare for possible UEE and submit actual IB results within 3 days after the official July release'),
      ],
    },
    {
      id: 'SUSS', name: 'Singapore University of Social Sciences',
      open: '2026-11-19', close: '2027-03-19', windowSource: 0,
      sources: [
        sussFulltimeUndergraduateApplicationGuide,
        source(checked, 'SUSS Full-time Undergraduate Admission Criteria', 'https://www.suss.edu.sg/admissions/application-process/eligibility/full-time-undergraduate-admission-criteria',
          'IB Diploma from an IB School; applicants must authorise IB to release transcripts to SUSS (institution code N038458). MTL requirement includes pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL; IB SL Language ab initio does not meet the requirement. Shortlisted applicants may undergo up to three assessment stages.'),
        source(checked, 'SUSS Full-time Undergraduate Document Checklist', 'https://www.suss.edu.sg/docs/default-source/dept_s-r-a/ftug-checklist.pdf?sfvrsn=300ecd65_9',
          'Official checklist states IB applicants may submit predicted scores issued by their school if they have not received the official result or have yet to take the final exam; an IB official transcript or school-attested IB Results Summary is also listed.'),
      ],
      facts: [
        fact(0, 'AY2027/28 IB application window', 'Full-time e-application 2026-11-19 to 2027-03-19; one full-time intake a year, with matriculation 2027-06-14 to 2027-07-23 and Semester 1 starting 2027-08-10.'),
        fact(1, 'IB academic requirement', 'IB Diploma from an IB School. Applicants must authorise the International Baccalaureate to release their IB transcripts to SUSS; the SUSS institution code is N038458.'),
        fact(2, 'IB May-session prediction exception', 'IB applicants may submit predicted scores issued by their school if they have not received the official result or have yet to take the final exam. The official checklist also lists an IB official transcript or school-attested IB Results Summary; no separate SUSS deadline for submitting actual May 2027 results was identified on the fetched pages.'),
        fact(1, 'IB MTL requirement', 'A pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL. IB SL Language ab initio or IGCSE MTL First Language does not meet the requirement.'),
        fact(0, 'Selection and acceptance dates', 'Shortlisted applicants may undergo up to three stages: response essay, online cognitive test, and programme-specific interview or assessment centre. Interviews 2027-01-18 to 2027-06-08; outcomes by email February-July 2027; acceptance windows 2027-01-04 to 2027-05-24 and 2027-06-01 to 2027-06-16.'),
      ],
      docs: [
        doc(0, 'Submit one online full-time e-application by 2027-03-19 and pay the non-refundable application fee'),
        doc(0, 'Choose up to four ranked programme choices; choices and ranking are final after submission'),
        doc(2, 'Submit IB transcript documents; predicted scores may be used if official results are not yet received or the final exam has not been taken'),
        doc(1, 'Authorise IB to release transcripts to SUSS using institution code N038458'),
        doc(1, 'Check MTL requirement: pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL; SL ab initio does not qualify'),
        doc(0, 'Prepare for response essay, online cognitive test and programme-specific interview/assessment if shortlisted'),
        doc(0, 'Upload up to two additional documents from 2027-04-01 if needed; only one submission is allowed'),
      ],
    },
  ],
}
