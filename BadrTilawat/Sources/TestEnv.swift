import Foundation

/// 2.10.335: the switches the CI's simulator checks and the screenshots use (BZ_ROUTE, BZ_DEMO, BZ_LINK …) are read from
/// here only — on the simulator they are the launch environment, on a real iPhone they are always empty, so no shortcut of
/// theirs exists in the App Store build's behaviour.
#if targetEnvironment(simulator)
let TEST_ENV: [String: String] = ProcessInfo.processInfo.environment
#else
let TEST_ENV: [String: String] = [:]
#endif
