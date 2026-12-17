# Template for Formula/agent-monitor.rb, which publish.yml regenerates on every
# release (version and tarball checksums filled in). The formula lives in this repo so
# it can be tapped directly:
#   brew tap roylet-gs/agent-monitor https://github.com/roylet-gs/agent-monitor
#   brew install agent-monitor
class AgentMonitor < Formula
  desc "Terminal dashboard for Claude Code agents across git worktrees"
  homepage "https://github.com/roylet-gs/agent-monitor"
  version "2.1.89"

  on_macos do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.89/agent-monitor-v2.1.89-darwin-arm64.tar.gz"
      sha256 "53a3f75204e5b000f8afa657c149092b0a53aad2e3f539bc1a3ff25ce32940b1"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.89/agent-monitor-v2.1.89-darwin-x64.tar.gz"
      sha256 "2f2eea87040121eef5c6446ba06e93cd1abafd61ba31d37df777dde1feadebbf"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.89/agent-monitor-v2.1.89-linux-arm64.tar.gz"
      sha256 "79583a622915599ae08ac82d293b571281dd2ec4c10f3b65d93f776b40861a20"
    end
    on_intel do
      url "https://github.com/roylet-gs/agent-monitor/releases/download/v2.1.89/agent-monitor-v2.1.89-linux-x64.tar.gz"
      sha256 "8e603507e1d0b59ca59e05909e768b619ffbb6c3d014a484c1a87eb631c4ee1c"
    end
  end

  def install
    bin.install "am", "am-tui", "am-hook"
  end

  def caveats
    "Run `am hooks install` once so Claude Code reports agent status to am."
  end

  test do
    assert_match "am-hook", shell_output("#{bin}/am-hook --version")
  end
end
