import Foundation
import Testing
@testable import AtlasKit

// The domain-shaped placement probes and the checker that rules on them.
//
// This whole file exists because the probes shipped unreachable: the client
// never asked for a domain, so every placement — for a language, for linear
// algebra, for church history — was a four-option recognition question, and the
// decode would have thrown on the first shaped one it was ever sent.

// MARK: - The checker

@Test func aNumberIsTheSameNumberHoweverItIsWritten() {
    // A fraction, a decimal, a percentage and a comma decimal are one answer.
    #expect(checkNumeric("0.75", "3/4"))
    #expect(checkNumeric("75%", "3/4"))
    #expect(checkNumeric("0,75", "3/4"))
    #expect(checkNumeric("3/4", "0.75"))
    // Labelled with the unit the question already fixed.
    #expect(checkNumeric("12cm", "12"))
    #expect(checkNumeric("$40", "40"))
    // pt-BR is a shipped language, so its currency has to come off too — the
    // web's regex named an uppercase R after lowercasing, so it never did.
    #expect(checkNumeric("R$ 40", "40"))
    // Scientific notation, both spellings.
    #expect(checkNumeric("3x10^2", "300"))
    #expect(checkNumeric("3e2", "300"))
}

/// "1,000" and "1.000" read as 1.0 before — a right answer of 1000 marked
/// wrong. Mirrors the same case in `answerCheck.test.ts`.
@Test func thousandsSeparatorsReadInEitherLanguage() {
    #expect(checkNumeric("1,000", "1000"))
    #expect(checkNumeric("1.000", "1000"))
    #expect(checkNumeric("1.000.000", "1000000"))
    #expect(checkNumeric("1.234,5", "1234.5"))
    #expect(checkNumeric("1,234.5", "1234.5"))
    #expect(checkNumeric("1,5", "1.5"))
    #expect(checkNumeric("1,000", "1"))
    #expect(!checkNumeric("1,000,5", "1000.5"))
    #expect(!checkNumeric("1,0000", "10000"))
}

/// The shapes the web does not read, this client does not read either.
@Test func theParserReadsWhatTheWebReads() {
    #expect(parseNumber(".5/2") == nil)
    #expect(parseNumber("1e2/4") == nil)
    #expect(parseNumber("3x10^2%") == 300)
    #expect(parseNumber("30º") == nil)
    #expect(parseNumber("-3/4") == -0.75)
}

@Test func theToleranceIsTightEnoughToBeWorthSomething() {
    // 0.5% relative: 0.333 is 1/3, 0.33 is a learner who rounded too early.
    #expect(checkNumeric("0.333", "1/3"))
    #expect(!checkNumeric("0.33", "1/3"))
    // Relative error is undefined at zero, so the tolerance goes absolute.
    #expect(checkNumeric("0.001", "0"))
    #expect(!checkNumeric("0.1", "0"))
}

@Test func whatIsNotANumberIsNotAnAnswer() {
    #expect(parseNumber("") == nil)
    #expect(parseNumber("about four") == nil)
    #expect(parseNumber("3/0") == nil)
    // Never graded right by accident: a non-answer must not match a non-answer.
    #expect(!checkNumeric("", ""))
}

@Test func aSpokenAnswerIsItsWordsAndTheirOrder() {
    // Dictation has no control over accents or punctuation, so neither counts.
    #expect(checkText("Está na mesa", ["esta na mesa"]))
    #expect(checkText("  ESTÁ,  na mesa! ", ["está na mesa"]))
    // Any one of the accepted phrasings is the answer.
    #expect(checkText("no problem", ["de nada", "no problem"]))
    // The words still have to be there, and in that order.
    #expect(!checkText("mesa na esta", ["esta na mesa"]))
    #expect(!checkText("", ["esta na mesa"]))
}

@Test func anOrderIsRightOnlyWholeAndInSequence() {
    #expect(checkOrder(["a", "b", "c"], ["a", "b", "c"]))
    #expect(!checkOrder(["a", "c", "b"], ["a", "b", "c"]))
    #expect(!checkOrder(["a", "b"], ["a", "b", "c"]))
}

// MARK: - Which shape gets asked for

/// The topic has no domain column — it was dropped because it could only drift
/// from the nodes it claimed to summarise. The map is what knows.
@Test func theTopicsDomainIsTheCommonestOneOnItsMap() {
    let node = { (id: String, domain: Domain) in
        ConceptNode(id: id, label: id, domain: domain)
    }
    #expect(topicDomainOf([
        node("a", .interpretive), node("b", .interpretive), node("c", .formal),
    ]) == .interpretive)
    // A map with nothing to say falls back to the pre-axis engine.
    #expect(topicDomainOf([node("a", .general), node("b", .general)]) == .general)
    #expect(topicDomainOf([]) == .general)
    // A map built before the axis carries no domain at all.
    #expect(topicDomainOf([ConceptNode(id: "a", label: "a")]) == .general)
}

/// A tie breaks on the domain seen first, as the web's `Map` does — the answer
/// reaches the placement's cache key, so the two clients must agree.
@Test func aTiedMapTakesTheDomainSeenFirst() {
    let node = { (id: String, domain: Domain) in ConceptNode(id: id, label: id, domain: domain) }
    #expect(topicDomainOf([node("a", .interpretive), node("b", .formal)]) == .interpretive)
    #expect(topicDomainOf([node("a", .formal), node("b", .interpretive)]) == .formal)
}
